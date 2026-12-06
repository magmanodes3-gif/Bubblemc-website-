import net from 'node:net';
import dgram from 'node:dgram';
import dns from 'node:dns/promises';
import crypto from 'node:crypto';

const HOST_RE = /^(?=.{1,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)*[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/i;

export function parseTarget(input, portInput) {
  let host = String(input || '').trim().toLowerCase().replace(/^[a-z]+:\/\//, '').replace(/\/.*$/, '');
  let port = portInput ? Number(portInput) : null;
  const m = host.match(/^(.+):(\d{1,5})$/);
  if (m && !host.includes('::')) { host = m[1]; port = port || Number(m[2]); }
  if (!HOST_RE.test(host) && !net.isIP(host)) throw new Error('That does not look like a valid server address');
  if (port !== null && (!Number.isInteger(port) || port < 1 || port > 65535)) throw new Error('Port must be between 1 and 65535');
  return { host, port };
}

function isPrivate(ip) {
  if (net.isIPv6(ip)) {
    const l = ip.toLowerCase();
    if (l.startsWith('::ffff:')) return isPrivate(l.slice(7));
    return l === '::1' || l === '::' || l.startsWith('fc') || l.startsWith('fd') || l.startsWith('fe8') || l.startsWith('fe9') || l.startsWith('fea') || l.startsWith('feb');
  }
  const [a, b] = ip.split('.').map(Number);
  return a === 0 || a === 10 || a === 127 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224;
}

async function resolvePublic(host) {
  if (net.isIP(host)) {
    if (isPrivate(host)) throw new Error('Private and local addresses cannot be checked');
    return host;
  }
  let addrs;
  try { addrs = await dns.lookup(host, { all: true }); } catch { throw new Error('The address could not be resolved'); }
  if (!addrs.length) throw new Error('The address could not be resolved');
  if (addrs.some((a) => isPrivate(a.address))) throw new Error('Private and local addresses cannot be checked');
  return addrs[0].address;
}

/* ---------- text helpers ---------- */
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

/* ---------- Java (Server List Ping) ---------- */
function pingJava(ip, port, host, timeout = 5000) {
  return new Promise((resolve, reject) => {
    const started = Date.now();
    const sock = net.connect({ host: ip, port });
    let buf = Buffer.alloc(0), stage = 0, status = null, pingSent = 0;
    const done = (err, val) => { sock.destroy(); err ? reject(err) : resolve(val); };
    sock.setTimeout(timeout, () => done(new Error('timeout')));
    sock.on('error', done);
    sock.on('connect', () => {
      const port16 = Buffer.alloc(2); port16.writeUInt16BE(port);
      sock.write(Buffer.concat([
        packet(varint(0), varint(765), mcString(host), port16, varint(1)),
        packet(varint(0))
      ]));
    });
    sock.on('data', (d) => {
      buf = Buffer.concat([buf, d]);
      if (buf.length > 1_000_000) return done(new Error('Response too large'));
      for (;;) {
        const len = readVarint(buf);
        if (!len || buf.length < len.next + len.value) return;
        const body = buf.subarray(len.next, len.next + len.value);
        buf = buf.subarray(len.next + len.value);
        const id = readVarint(body);
        if (stage === 0) {
          const sl = readVarint(body, id.next);
          try { status = JSON.parse(body.subarray(sl.next, sl.next + sl.value).toString('utf8')); }
          catch { return done(new Error('Not a Minecraft Java server')); }
          stage = 1;
          pingSent = Date.now();
          const payload = Buffer.alloc(8); payload.writeBigInt64BE(BigInt(pingSent));
          sock.write(packet(varint(1), payload));
        } else {
          return done(null, { status, latency: Date.now() - pingSent, connectMs: pingSent - started });
        }
      }
    });
    sock.on('close', () => { if (status && stage === 1) done(null, { status, latency: null }); });
  });
}

async function checkJava(host, port, explicitPort) {
  let target = host, tport = port ?? 25565;
  if (!explicitPort && !net.isIP(host)) {
    try {
      const srv = await dns.resolveSrv(`_minecraft._tcp.${host}`);
      if (srv[0]) { target = srv[0].name; tport = srv[0].port; }
    } catch { /* no SRV record */ }
  }
  const ip = await resolvePublic(target);
  const r = await pingJava(ip, tport, host, 5000);
  const s = r.status;
  const motd = flattenChat(s.description);
  return {
    edition: 'java', online: true,
    players: { online: s.players?.online ?? 0, max: s.players?.max ?? 0 },
    version: s.version?.name || 'Unknown',
    motd: String(motd).slice(0, 500),
    latency: r.latency, port: tport
  };
}

/* ---------- Bedrock (RakNet unconnected ping) ---------- */
const MAGIC = Buffer.from('00ffff00fefefefefdfdfdfd12345678', 'hex');
async function checkBedrock(host, port) {
  const ip = await resolvePublic(host);
  const p = port ?? 19132;
  return new Promise((resolve, reject) => {
    const sock = dgram.createSocket(net.isIPv6(ip) ? 'udp6' : 'udp4');
    const t0 = Date.now();
    const timer = setTimeout(() => { sock.close(); reject(new Error('timeout')); }, 4000);
    sock.on('error', (e) => { clearTimeout(timer); sock.close(); reject(e); });
    sock.on('message', (msg) => {
      clearTimeout(timer);
      const latency = Date.now() - t0;
      sock.close();
      if (msg[0] !== 0x1c || msg.length < 35) return reject(new Error('Not a Bedrock server'));
      const strLen = msg.readUInt16BE(33);
      const parts = msg.subarray(35, 35 + strLen).toString('utf8').split(';');
      if (parts[0] !== 'MCPE' && parts[0] !== 'MCEE') return reject(new Error('Not a Bedrock server'));
      resolve({
        edition: 'bedrock', online: true,
        players: { online: Number(parts[4]) || 0, max: Number(parts[5]) || 0 },
        version: parts[3] || 'Unknown',
        motd: [parts[1], parts[7]].filter(Boolean).join(' · ').slice(0, 500),
        latency, port: p
      });
    });
    const ping = Buffer.alloc(33);
    ping[0] = 0x01;
    ping.writeBigInt64BE(BigInt(Date.now()), 1);
    MAGIC.copy(ping, 9);
    ping.writeBigInt64BE(BigInt('0x' + crypto.randomBytes(7).toString('hex')), 25);
    sock.send(ping, p, ip);
  });
}

/* ---------- public API ---------- */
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
  try {
    // first success wins; Java is attempted first in the list but both race
    value = await Promise.any(tries);
  } catch (agg) {
    const firstMsg = agg.errors?.map((e) => e.message).find((m) => /resolved|Private|valid/.test(m));
    if (firstMsg) throw new Error(firstMsg);
    value = { online: false, edition: type === 'auto' ? null : type };
  }
  value = { ...value, host, queriedAt: new Date().toISOString() };
  if (cache.size > 500) cache.clear();
  cache.set(key, { at: Date.now(), value });
  return value;
}
