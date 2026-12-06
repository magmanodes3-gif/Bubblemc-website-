/**
 * Server status checker for Cloudflare Workers.
 * Java: Server List Ping over a TCP socket. Bedrock: Workers cannot send UDP, so the
 * public mcstatus.io API does the ping for us.
 */
import { connect } from 'cloudflare:sockets';

const HOST_RE = /^(?=.{1,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)*[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/i;
const IPV4 = /^\d{1,3}(\.\d{1,3}){3}$/;
const isIP = (s) => IPV4.test(s) || s.includes(':');

export function parseTarget(input, portInput) {
  let host = String(input || '').trim().toLowerCase().replace(/^[a-z]+:\/\//, '').replace(/\/.*$/, '');
  let port = portInput ? Number(portInput) : null;
  const m = host.match(/^(.+):(\d{1,5})$/);
  if (m && !host.includes('::')) { host = m[1]; port = port || Number(m[2]); }
  if (!HOST_RE.test(host) && !isIP(host)) throw new Error('That does not look like a valid server address');
  if (port !== null && (!Number.isInteger(port) || port < 1 || port > 65535)) throw new Error('Port must be between 1 and 65535');
  return { host, port };
}

function isPrivate(ip) {
  if (ip.includes(':')) {
    const l = ip.toLowerCase();
    if (l.startsWith('::ffff:')) return isPrivate(l.slice(7));
    return l === '::1' || l === '::' || /^f[cd]/.test(l) || /^fe[89ab]/.test(l);
  }
  const [a, b] = ip.split('.').map(Number);
  return a === 0 || a === 10 || a === 127 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224;
}

async function doh(name, type) {
  const r = await fetch(`https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(name)}&type=${type}`, {
    headers: { accept: 'application/dns-json' }, signal: AbortSignal.timeout(4000)
  });
  if (!r.ok) throw new Error('dns');
  return (await r.json()).Answer || [];
}

async function resolvePublic(host) {
  if (isIP(host)) {
    if (isPrivate(host)) throw new Error('Private and local addresses cannot be checked');
    return host;
  }
  let answers;
  try { answers = (await doh(host, 'A')).filter((a) => a.type === 1); } catch { throw new Error('The address could not be resolved'); }
  if (!answers.length) throw new Error('The address could not be resolved');
  if (answers.some((a) => isPrivate(a.data))) throw new Error('Private and local addresses cannot be checked');
  return answers[0].data;
}

/* ---------- helpers ---------- */
const varint = (n) => {
  const out = [];
  n >>>= 0;
  do { let b = n & 0x7f; n >>>= 7; if (n) b |= 0x80; out.push(b); } while (n);
  return Buffer.from(out);
};
const packet = (...parts) => { const body = Buffer.concat(parts); return Buffer.concat([varint(body.length), body]); };
const mcString = (s) => { const b = Buffer.from(s, 'utf8'); return Buffer.concat([varint(b.length), b]); };
function readVarint(buf, off = 0) {
  let n = 0, shift = 0, i = off;
  for (;;) {
    if (i >= buf.length) return null;
    const b = buf[i++];
    n |= (b & 0x7f) << shift;
    if (!(b & 0x80)) break;
    shift += 7;
    if (shift > 35) throw new Error('Bad VarInt');
  }
  return { value: n, next: i };
}
function flattenChat(c) {
  if (c == null) return '';
  if (typeof c === 'string') return c;
  if (Array.isArray(c)) return c.map(flattenChat).join('');
  const colors = { black: '0', dark_blue: '1', dark_green: '2', dark_aqua: '3', dark_red: '4', dark_purple: '5', gold: '6', gray: '7', dark_gray: '8', blue: '9', green: 'a', aqua: 'b', red: 'c', light_purple: 'd', yellow: 'e', white: 'f' };
  const pre = (c.color && colors[c.color] ? '§' + colors[c.color] : '') + (c.bold ? '§l' : '');
  return pre + (c.text || '') + (c.extra ? flattenChat(c.extra) : '');
}

/* ---------- Java ---------- */
async function pingJava(ip, port, host, timeout = 5000) {
  const socket = connect({ hostname: ip, port });
  const timer = setTimeout(() => socket.close().catch(() => {}), timeout);
  try {
    const writer = socket.writable.getWriter();
    const reader = socket.readable.getReader();
    const port16 = Buffer.alloc(2); port16.writeUInt16BE(port);
    await writer.write(Buffer.concat([packet(varint(0), varint(765), mcString(host), port16, varint(1)), packet(varint(0))]));
    let buf = Buffer.alloc(0), status = null, pingSent = 0;
    for (;;) {
      const { value, done } = await reader.read();
      if (done) throw new Error('Connection closed');
      buf = Buffer.concat([buf, Buffer.from(value)]);
      if (buf.length > 1_000_000) throw new Error('Response too large');
      for (;;) {
        const len = readVarint(buf);
        if (!len || buf.length < len.next + len.value) break;
        const body = buf.subarray(len.next, len.next + len.value);
        buf = buf.subarray(len.next + len.value);
        const id = readVarint(body);
        if (!status) {
          const sl = readVarint(body, id.next);
          try { status = JSON.parse(body.subarray(sl.next, sl.next + sl.value).toString('utf8')); }
          catch { throw new Error('Not a Minecraft Java server'); }
          pingSent = Date.now();
          const payload = Buffer.alloc(8); payload.writeBigInt64BE(BigInt(pingSent));
          await writer.write(packet(varint(1), payload));
        } else return { status, latency: Date.now() - pingSent };
      }
    }
  } finally { clearTimeout(timer); socket.close().catch(() => {}); }
}

async function checkJava(host, port, explicitPort) {
  let target = host, tport = port ?? 25565;
  if (!explicitPort && !isIP(host)) {
    try {
      const srv = (await doh(`_minecraft._tcp.${host}`, 'SRV')).find((a) => a.type === 33);
      if (srv) { const [, , p, t] = srv.data.split(' '); target = t.replace(/\.$/, ''); tport = Number(p); }
    } catch { /* no SRV record */ }
  }
  const ip = await resolvePublic(target);
  const r = await pingJava(ip, tport, host);
  const s = r.status;
  return {
    edition: 'java', online: true,
    players: { online: s.players?.online ?? 0, max: s.players?.max ?? 0 },
    version: s.version?.name || 'Unknown',
    motd: String(flattenChat(s.description)).slice(0, 500),
    latency: r.latency, port: tport
  };
}

/* ---------- Bedrock via mcstatus.io ---------- */
async function checkBedrock(host, port) {
  await resolvePublic(host);
  const p = port ?? 19132;
  const r = await fetch(`https://api.mcstatus.io/v2/status/bedrock/${encodeURIComponent(host)}:${p}`, { signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error('Bedrock lookup failed');
  const j = await r.json();
  if (!j.online) throw new Error('offline');
  return {
    edition: 'bedrock', online: true,
    players: { online: j.players?.online ?? 0, max: j.players?.max ?? 0 },
    version: j.version?.name || 'Unknown',
    motd: String(j.motd?.clean || '').slice(0, 500),
    latency: null, port: p
  };
}

/* ---------- public ---------- */
const cache = new Map();
export async function checkServer(input, portInput, type = 'auto') {
  const { host, port } = parseTarget(input, portInput);
  const key = `${host}:${port}:${type}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < 20_000) return hit.value;
  const tries = [];
  if (type === 'auto' || type === 'java') tries.push(checkJava(host, port, port !== null));
  if (type === 'auto' || type === 'bedrock') tries.push(checkBedrock(host, port));
  let value;
  try { value = await Promise.any(tries); }
  catch (agg) {
    const firstMsg = agg.errors?.map((e) => e.message).find((m) => /resolved|Private|valid/.test(m));
    if (firstMsg) throw new Error(firstMsg);
    value = { online: false, edition: type === 'auto' ? null : type };
  }
  value = { ...value, host, queriedAt: new Date().toISOString() };
  if (cache.size > 200) cache.clear();
  cache.set(key, { at: Date.now(), value });
  return value;
}
