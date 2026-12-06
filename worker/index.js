/**
 * BubbleMC on Cloudflare Workers: static site + a small JSON API backed by D1.
 * Orders go through WhatsApp links, so there are no player accounts, orders or uploads here.
 * Admin credentials are Worker secrets (ADMIN_USER, ADMIN_PASS). Sessions live in D1.
 */
import { SETTING_DEFAULTS } from './defaults.js';
import { checkServer } from './status.js';

const COOKIE = 'bmc_sid';
const SESSION_MS = 14 * 24 * 3600 * 1000;
const enc = new TextEncoder();

const json = (data, status = 200, headers = {}) =>
  new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers } });
const bad = (msg, status = 400) => json({ error: msg }, status);

const toHex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
const sha256 = async (s) => toHex(await crypto.subtle.digest('SHA-256', enc.encode(s)));
async function safeEqual(a, b) {
  const [x, y] = await Promise.all([crypto.subtle.digest('SHA-256', enc.encode(a)), crypto.subtle.digest('SHA-256', enc.encode(b))]);
  const xa = new Uint8Array(x), ya = new Uint8Array(y);
  let d = 0;
  for (let i = 0; i < xa.length; i++) d |= xa[i] ^ ya[i];
  return d === 0;
}
const newToken = () => { const b = crypto.getRandomValues(new Uint8Array(32)); return btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };

function readCookie(req, name) {
  for (const part of (req.headers.get('cookie') || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i).trim() === name) return decodeURIComponent(part.slice(i + 1).trim());
  }
  return null;
}

const SECURITY = {
  'content-security-policy': "default-src 'self'; script-src 'self'; style-src 'self' https://fonts.googleapis.com; style-src-attr 'unsafe-inline'; font-src 'self' https://fonts.gstatic.com; img-src 'self' data: blob:; connect-src 'self'; frame-ancestors 'none'; object-src 'none'; base-uri 'self'",
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'no-referrer',
  'strict-transport-security': 'max-age=31536000; includeSubDomains',
  'cross-origin-opener-policy': 'same-origin'
};
const withSecurity = (res) => {
  const r = new Response(res.body, res);
  for (const [k, v] of Object.entries(SECURITY)) r.headers.set(k, v);
  return r;
};

/* ---------- data ---------- */
async function getSettings(db) {
  const out = { ...SETTING_DEFAULTS };
  const { results } = await db.prepare('SELECT key,value FROM settings').all();
  for (const r of results) if (r.key in SETTING_DEFAULTS) out[r.key] = r.value;
  return out;
}
const audit = (db, who, action, type = '', id = '', details = '') =>
  db.prepare('INSERT INTO audit_log(admin_name,action,target_type,target_id,details) VALUES(?,?,?,?,?)').bind(who, action, type, String(id), String(details).slice(0, 1000)).run();

/* ---------- validators ---------- */
const str = (max, min = 0) => (v) => {
  const s = String(v ?? '').trim();
  if (s.length < min || s.length > max) throw new Error(min ? `Required (max ${max} characters)` : `Max ${max} characters`);
  return s;
};
const int = (min, max) => (v) => {
  const n = Number(v);
  if (!Number.isInteger(n) || n < min || n > max) throw new Error(`Must be a whole number from ${min} to ${max}`);
  return n;
};
const hex = (v) => { if (!/^#[0-9a-f]{6}$/i.test(String(v))) throw new Error('Color must look like #aabbcc'); return String(v).toLowerCase(); };
const flag = (v) => (v === true || v === 1 || v === '1' || v === 'true' ? 1 : 0);

const CRUD = {
  ranks: { table: 'ranks', order: 'sort,price_cents,id', fields: { name: str(24, 1), color: hex, price_cents: int(0, 10_000_000), description: str(600), benefits: str(2000), sort: int(0, 9999), active: flag } },
  packages: { table: 'coin_packages', order: 'sort,price_cents,id', fields: { name: str(40, 1), coins: int(1, 1_000_000_000), price_cents: int(0, 10_000_000), sort: int(0, 9999), active: flag } },
  announcements: { table: 'announcements', order: 'id DESC', fields: { title: str(80, 1), body: str(1000), active: flag } }
};

/* ---------- tiny in-memory rate limit (per isolate, best effort; add a Cloudflare rate rule for hard limits) ---------- */
const hits = new Map();
function limited(key, max, windowMs) {
  const now = Date.now();
  const arr = (hits.get(key) || []).filter((t) => now - t < windowMs);
  arr.push(now); hits.set(key, arr);
  if (hits.size > 2000) hits.clear();
  return arr.length > max;
}

/* ---------- API ---------- */
async function adminFrom(request, db) {
  const t = readCookie(request, COOKIE);
  if (!t) return null;
  const h = await sha256(t);
  const row = await db.prepare('SELECT expires_at FROM sessions WHERE token_hash=?').bind(h).first();
  if (!row) return null;
  if (row.expires_at < Date.now()) { await db.prepare('DELETE FROM sessions WHERE token_hash=?').bind(h).run(); return null; }
  return { username: 'admin', role: 'admin' };
}

async function handleApi(request, env, url) {
  const db = env.DB;
  const method = request.method;
  const path = url.pathname.replace(/^\/api/, '') || '/';
  if (!['GET', 'HEAD'].includes(method) && request.headers.get('x-requested-with') !== 'bubblemc') return bad('Blocked request', 403);
  const ip = request.headers.get('cf-connecting-ip') || 'unknown';
  const body = async () => { try { return await request.json(); } catch { return {}; } };
  const me = await adminFrom(request, db);
  const publicUser = me && { id: 1, username: me.username, email: '', role: 'admin', coins: 0 };

  if (path === '/bootstrap' && method === 'GET') {
    const [settings, ann, ranks, packs] = await Promise.all([
      getSettings(db),
      db.prepare('SELECT id,title,body,created_at FROM announcements WHERE active=1 ORDER BY id DESC LIMIT 5').all(),
      db.prepare('SELECT id,name,color,price_cents,description,benefits FROM ranks WHERE active=1 ORDER BY sort,price_cents,id').all(),
      db.prepare('SELECT id,name,coins,price_cents FROM coin_packages WHERE active=1 ORDER BY sort,price_cents,id').all()
    ]);
    return json({ settings, announcements: ann.results, ranks: ranks.results, packages: packs.results, user: publicUser, features: { passwordReset: false, accounts: false } });
  }

  if (path === '/status' && method === 'GET') {
    if (limited(`st:${ip}`, 20, 60_000)) return bad('Slow down, too many checks', 429);
    try {
      const type = ['java', 'bedrock'].includes(url.searchParams.get('type')) ? url.searchParams.get('type') : 'auto';
      return json(await checkServer(url.searchParams.get('host'), url.searchParams.get('port'), type));
    } catch (e) { return bad(e.message); }
  }
  if (path === '/status/self' && method === 'GET') {
    if (limited(`ss:${ip}`, 60, 60_000)) return bad('Too many requests', 429);
    const s = await getSettings(db);
    try { return json(await checkServer(s.server_ip, s.server_port, 'auto')); } catch { return json({ online: false }); }
  }

  if (path === '/auth/login' && method === 'POST') {
    if (!env.ADMIN_USER || !env.ADMIN_PASS) return bad('Admin login is not set up yet', 503);
    const recent = await db.prepare('SELECT COUNT(*) c FROM login_fails WHERE ip=? AND at>?').bind(ip, Date.now() - 15 * 60_000).first();
    if (recent.c >= 10) return bad('Too many login attempts, try again in a few minutes', 429);
    const b = await body();
    const okUser = await safeEqual(String(b.username || ''), env.ADMIN_USER);
    const okPass = await safeEqual(String(b.password || ''), env.ADMIN_PASS);
    if (!(okUser && okPass)) {
      await db.batch([
        db.prepare('INSERT INTO login_fails(ip,at) VALUES(?,?)').bind(ip, Date.now()),
        db.prepare('DELETE FROM login_fails WHERE at<?').bind(Date.now() - 24 * 3600_000)
      ]);
      return bad('Wrong username or password', 401);
    }
    const token = newToken();
    await db.batch([
      db.prepare('INSERT INTO sessions(token_hash,expires_at) VALUES(?,?)').bind(await sha256(token), Date.now() + SESSION_MS),
      db.prepare('DELETE FROM sessions WHERE expires_at<?').bind(Date.now()),
      db.prepare('DELETE FROM login_fails WHERE ip=?').bind(ip)
    ]);
    await audit(db, 'admin', 'login', '', '', ip);
    return json({ user: { id: 1, username: 'admin', email: '', role: 'admin', coins: 0 } }, 200,
      { 'set-cookie': `${COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${SESSION_MS / 1000}` });
  }
  if (path === '/auth/logout' && method === 'POST') {
    const t = readCookie(request, COOKIE);
    if (t) await db.prepare('DELETE FROM sessions WHERE token_hash=?').bind(await sha256(t)).run();
    return json({ ok: true }, 200, { 'set-cookie': `${COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0` });
  }

  /* ----- admin ----- */
  if (path.startsWith('/admin')) {
    if (!me) return bad('Admin access required', 401);
    const sub = path.slice('/admin'.length);

    if (sub === '/stats' && method === 'GET') {
      const c = (sql) => db.prepare(sql).first().then((r) => r.c);
      const [ranks, packages, announcements] = await Promise.all([c('SELECT COUNT(*) c FROM ranks WHERE active=1'), c('SELECT COUNT(*) c FROM coin_packages WHERE active=1'), c('SELECT COUNT(*) c FROM announcements WHERE active=1')]);
      return json({ ranks, packages, announcements });
    }
    if (sub === '/audit' && method === 'GET') {
      return json((await db.prepare('SELECT id,admin_name,action,target_type,target_id,details,created_at FROM audit_log ORDER BY id DESC LIMIT 200').all()).results);
    }
    if (sub === '/settings' && method === 'GET') return json(await getSettings(db));
    if (sub === '/settings' && method === 'PUT') {
      const b = await body();
      const stmts = [], changed = [];
      try {
        for (const k of Object.keys(SETTING_DEFAULTS)) {
          if (b[k] === undefined) continue;
          const v = String(b[k]).trim().slice(0, 2000);
          if (/_url$|^dev_website$|_discord$|_whatsapp$/.test(k) && v && !/^https?:\/\//i.test(v) && k !== 'order_whatsapp') throw new Error(`${k} must start with http:// or https://`);
          stmts.push(db.prepare('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').bind(k, v));
          changed.push(k);
        }
      } catch (e) { return bad(e.message); }
      if (stmts.length) await db.batch(stmts);
      await audit(db, 'admin', 'settings.update', 'settings', '', changed.join(', '));
      return json({ ok: true });
    }

    const m = sub.match(/^\/(ranks|packages|announcements)(?:\/(\d+))?$/);
    if (m) {
      const cfg = CRUD[m[1]], id = m[2] ? Number(m[2]) : null, cols = Object.keys(cfg.fields);
      const clean = (b) => Object.fromEntries(cols.map((c) => [c, cfg.fields[c](b?.[c])]));
      const label = (r) => r.name || r.title;
      if (!id && method === 'GET') return json((await db.prepare(`SELECT * FROM ${cfg.table} ORDER BY ${cfg.order}`).all()).results);
      if (!id && method === 'POST') {
        let v; try { v = clean(await body()); } catch (e) { return bad(e.message); }
        const r = await db.prepare(`INSERT INTO ${cfg.table}(${cols.join(',')}) VALUES(${cols.map(() => '?').join(',')})`).bind(...cols.map((c) => v[c])).run();
        await audit(db, 'admin', `${m[1]}.create`, cfg.table, r.meta.last_row_id, label(v));
        return json({ id: r.meta.last_row_id });
      }
      if (id && method === 'PUT') {
        let v; try { v = clean(await body()); } catch (e) { return bad(e.message); }
        const r = await db.prepare(`UPDATE ${cfg.table} SET ${cols.map((c) => `${c}=?`).join(',')} WHERE id=?`).bind(...cols.map((c) => v[c]), id).run();
        if (!r.meta.changes) return bad('Not found', 404);
        await audit(db, 'admin', `${m[1]}.update`, cfg.table, id, `${label(v)} | ${JSON.stringify(v).slice(0, 600)}`);
        return json({ ok: true });
      }
      if (id && method === 'DELETE') {
        const row = await db.prepare(`SELECT * FROM ${cfg.table} WHERE id=?`).bind(id).first();
        if (!row) return bad('Not found', 404);
        await db.prepare(`DELETE FROM ${cfg.table} WHERE id=?`).bind(id).run();
        await audit(db, 'admin', `${m[1]}.delete`, cfg.table, id, label(row));
        return json({ ok: true });
      }
    }
    return bad('Not found', 404);
  }
  return bad('Not found', 404);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/api/')) {
      try { return withSecurity(await handleApi(request, env, url)); }
      catch (e) { console.error(e); return withSecurity(bad('Something went wrong', 500)); }
    }
    return withSecurity(await env.ASSETS.fetch(request));
  }
};
