import express from 'express';
import multer from 'multer';
import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import rateLimit from 'express-rate-limit';
import { db, tx, getSettings, UPLOAD_DIR } from './db.js';
import { startSession, endSession, dropUserSessions, requireUser, publicUser } from './auth.js';
import { checkServer } from './mcstatus.js';
import { invoiceHtml } from './invoice.js';
import { notifyNewOrder, sendOrderWithProof, proofToDiscord,notifyOrderStatus, notifyOrderCancelledByPlayer, canEmail, sendPasswordReset } from './notify.js';

export const api = express.Router();

const limiter = (windowMin, max, msg) =>
  rateLimit({ windowMs: windowMin * 60_000, limit: max, standardHeaders: true, legacyHeaders: false, message: { error: msg } });

const USERNAME_RE = /^[A-Za-z0-9_]{3,16}$/;
const EMAIL_RE = /^[^\s@]{1,64}@[^\s@]{1,255}\.[^\s@]{2,}$/;
const bad = (res, msg, code = 400) => res.status(code).json({ error: msg });

/* ---------- bootstrap ---------- */
api.get('/bootstrap', (req, res) => {
  res.json({
    settings: getSettings(),
    announcements: db.prepare('SELECT id,title,body,created_at FROM announcements WHERE active=1 ORDER BY id DESC LIMIT 5').all(),
    ranks: db.prepare('SELECT id,name,color,price_cents,description,benefits FROM ranks WHERE active=1 ORDER BY sort,price_cents,id').all(),
    packages: db.prepare('SELECT id,name,coins,price_cents FROM coin_packages WHERE active=1 ORDER BY sort,price_cents,id').all(),
    user: publicUser(req.user),
    features: { passwordReset: canEmail() }
  });
});

/* ---------- auth ---------- */
api.post('/auth/register', limiter(60, 10, 'Too many sign-ups from this network, try again later'), (req, res) => {
  const { username = '', email = '', password = '' } = req.body || {};
  if (!USERNAME_RE.test(username)) return bad(res, 'Username must be your Minecraft name: 3 to 16 letters, numbers or underscores');
  if (!EMAIL_RE.test(email)) return bad(res, 'Enter a valid email address');
  if (typeof password !== 'string' || password.length < 8 || password.length > 72) return bad(res, 'Password must be 8 to 72 characters');
  if (db.prepare('SELECT 1 FROM users WHERE username=? OR email=?').get(username, email)) return bad(res, 'That username or email is already registered', 409);
  const r = db.prepare('INSERT INTO users(username,email,pass_hash) VALUES(?,?,?)').run(username, email, bcrypt.hashSync(password, 11));
  startSession(req, res, Number(r.lastInsertRowid));
  res.json({ user: publicUser(db.prepare('SELECT * FROM users WHERE id=?').get(r.lastInsertRowid)) });
});

api.post('/auth/login', limiter(15, 20, 'Too many login attempts, try again in a few minutes'), (req, res) => {
  const { username = '', password = '' } = req.body || {};
  const u = db.prepare('SELECT * FROM users WHERE username=? OR email=?').get(String(username), String(username));
  // always run a hash comparison so timing does not reveal whether the account exists
  const ok = bcrypt.compareSync(String(password), u?.pass_hash || '$2a$11$invalidinvalidinvalidinvalidinvalidinvalidinvalidinvali');
  if (!u || !ok) return bad(res, 'Wrong username or password', 401);
  if (u.banned) return bad(res, 'This account is suspended', 403);
  startSession(req, res, u.id);
  res.json({ user: publicUser(u) });
});

/* ---------- password reset by email ---------- */
const RESET_TTL_MS = 60 * 60 * 1000;
const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');

api.post('/auth/forgot', limiter(15, 5, 'Too many reset requests, try again later'), (req, res) => {
  if (!canEmail()) return bad(res, 'Password reset by email is not available. Ask staff on Discord.', 503);
  const email = String(req.body?.email || '').trim();
  // identical answer whether or not the account exists, so emails cannot be probed
  if (EMAIL_RE.test(email)) {
    const u = db.prepare('SELECT id,username,email,banned FROM users WHERE email=?').get(email);
    if (u && !u.banned && !u.email.endsWith('@admin.local')
      && !db.prepare("SELECT 1 FROM password_resets WHERE user_id=? AND created_at > datetime('now','-1 minute')").get(u.id)) {
      const token = crypto.randomBytes(32).toString('base64url');
      tx(() => {
        db.prepare('DELETE FROM password_resets WHERE user_id=?').run(u.id);
        db.prepare('INSERT INTO password_resets(token_hash,user_id,expires_at) VALUES(?,?,?)').run(sha(token), u.id, Date.now() + RESET_TTL_MS);
      });
      sendPasswordReset(u, token);
    }
  }
  res.json({ ok: true });
});

api.post('/auth/reset', limiter(15, 10, 'Too many attempts, try again later'), (req, res) => {
  const { token = '', password = '' } = req.body || {};
  if (typeof password !== 'string' || password.length < 8 || password.length > 72) return bad(res, 'Password must be 8 to 72 characters');
  const ok = tx(() => {
    const row = db.prepare('SELECT user_id,expires_at FROM password_resets WHERE token_hash=?').get(sha(String(token)));
    if (!row) return false;
    db.prepare('DELETE FROM password_resets WHERE user_id=?').run(row.user_id); // single use
    if (row.expires_at < Date.now()) return false;
    db.prepare('UPDATE users SET pass_hash=? WHERE id=?').run(bcrypt.hashSync(password, 11), row.user_id);
    dropUserSessions(row.user_id);
    return true;
  });
  if (!ok) return bad(res, 'This reset link is invalid or has expired. Request a new one.');
  res.json({ ok: true });
});
setInterval(() => db.prepare('DELETE FROM password_resets WHERE expires_at<?').run(Date.now()), 3600_000).unref();

api.post('/auth/logout', (req, res) => { endSession(req, res); res.json({ ok: true }); });

api.post('/auth/password', requireUser, limiter(15, 10, 'Too many attempts'), (req, res) => {
  const { current = '', next = '' } = req.body || {};
  const u = db.prepare('SELECT * FROM users WHERE id=?').get(req.user.id);
  if (!bcrypt.compareSync(String(current), u.pass_hash)) return bad(res, 'Current password is wrong', 403);
  if (typeof next !== 'string' || next.length < 8 || next.length > 72) return bad(res, 'New password must be 8 to 72 characters');
  db.prepare('UPDATE users SET pass_hash=? WHERE id=?').run(bcrypt.hashSync(next, 11), u.id);
  dropUserSessions(u.id);
  startSession(req, res, u.id);
  res.json({ ok: true });
});

/* ---------- server status ---------- */
api.get('/status', limiter(1, 20, 'Slow down, too many checks'), async (req, res) => {
  try {
    const type = ['java', 'bedrock'].includes(req.query.type) ? req.query.type : 'auto';
    res.json(await checkServer(req.query.host, req.query.port, type));
  } catch (e) { bad(res, e.message); }
});

api.get('/status/self', limiter(1, 60, 'Too many requests'), async (_req, res) => {
  const s = getSettings();
  try { res.json(await checkServer(s.server_ip, s.server_port, 'auto')); }
  catch { res.json({ online: false }); }
});

/* ---------- payment methods ---------- */
api.get('/payment-methods', requireUser, (_req, res) => {
  res.json(db.prepare('SELECT id,name,country,currency,rate,account_label,account_value,instructions FROM payment_methods WHERE active=1 ORDER BY sort,id').all());
});

/* ---------- orders ---------- */
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024, files: 1, fields: 12 } });

function sniffImage(b) {
  if (b.length > 12 && b[0] === 0x89 && b.toString('latin1', 1, 4) === 'PNG') return 'png';
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpg';
  if (b.length > 12 && b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP') return 'webp';
  return null;
}

const money = (usdCents, rate, cur) => {
  const v = (usdCents / 100) * rate;
  return cur === 'USD' || rate === 1 ? Math.round(v * 100) / 100 : Math.ceil(v);
};

api.post('/orders', requireUser, limiter(60, 15, 'Too many orders submitted, try again later'),
  (req, res, next) => upload.single('screenshot')(req, res, (err) => err ? bad(res, err.code === 'LIMIT_FILE_SIZE' ? 'Screenshot must be under 5 MB' : 'Upload failed') : next()),
  async (req, res) => {
    const b = req.body || {};
    const type = b.item_type === 'coins' ? 'coins' : b.item_type === 'rank' ? 'rank' : null;
    if (!type) return bad(res, 'Choose a rank or coin package');
    const item = type === 'rank'
      ? db.prepare('SELECT id,name,price_cents FROM ranks WHERE id=? AND active=1').get(Number(b.item_id))
      : db.prepare('SELECT id,name,price_cents,coins FROM coin_packages WHERE id=? AND active=1').get(Number(b.item_id));
    if (!item) return bad(res, 'That item is no longer available');
    const m = db.prepare('SELECT * FROM payment_methods WHERE id=? AND active=1').get(Number(b.method_id));
    if (!m) return bad(res, 'Choose a payment method');
    const mc = String(b.mc_username || '').trim();
    if (!USERNAME_RE.test(mc)) return bad(res, 'Enter your Minecraft username (3 to 16 letters, numbers or underscores)');
    const txn = String(b.txn_id || '').trim();
    if (txn.length < 4 || txn.length > 64 || /[<>]/.test(txn)) return bad(res, 'Enter the transaction ID from your payment receipt');
    const note = String(b.note || '').trim().slice(0, 500);
    if (!req.file) return bad(res, 'Upload a screenshot of your payment');
    const ext = sniffImage(req.file.buffer);
    if (!ext) return bad(res, 'Screenshot must be a PNG, JPG or WebP image');
    if (db.prepare("SELECT 1 FROM orders WHERE lower(txn_id)=lower(?) AND method_id=? AND status NOT IN ('rejected','cancelled')").get(txn, m.id))
      return bad(res, 'An order with this transaction ID already exists', 409);

    // With a Discord webhook the screenshot goes to staff there and is never kept on this server.
    const toDiscord = proofToDiscord();
    let file = '';
    if (!toDiscord) {
      file = `${crypto.randomBytes(16).toString('hex')}.${ext}`;
      fs.writeFileSync(path.join(UPLOAD_DIR, file), req.file.buffer, { flag: 'wx' });
    }
    const payAmount = money(item.price_cents, m.rate, m.currency);
    const id = tx(() => {
      const r = db.prepare(`INSERT INTO orders(user_id,mc_username,item_type,item_id,item_name,coins_amount,amount_cents,country,method_id,method_name,pay_currency,pay_amount,txn_id,screenshot,customer_note)
        VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`)
        .run(req.user.id, mc, type, item.id, item.name, item.coins || 0, item.price_cents, m.country, m.id, m.name, m.currency, payAmount, txn, file, note);
      const oid = Number(r.lastInsertRowid);
      db.prepare('UPDATE orders SET invoice_no=? WHERE id=?').run(`BMC-${new Date().getUTCFullYear()}-${String(oid).padStart(6, '0')}`, oid);
      db.prepare('INSERT INTO order_events(order_id,actor_id,status,note) VALUES(?,?,?,?)').run(oid, req.user.id, 'pending', 'Order placed. Waiting for staff to verify your payment.');
      return oid;
    });
    const order = db.prepare('SELECT * FROM orders WHERE id=?').get(id);
    if (toDiscord) {
      try { await sendOrderWithProof(order, { buffer: req.file.buffer, ext }); }
      catch (e) {
        // staff never saw the proof, so do not keep an order they cannot verify
        console.error('[orders] could not deliver screenshot to Discord:', e.message);
        tx(() => { db.prepare('DELETE FROM order_events WHERE order_id=?').run(id); db.prepare('DELETE FROM orders WHERE id=?').run(id); });
        return bad(res, 'We could not send your payment proof to our staff. Please try again in a minute.', 502);
      }
    } else notifyNewOrder(order);
    notifyOrderStatus(id, 'pending');
    res.json({ id });
  });

const ORDER_COLS = 'id,invoice_no,mc_username,item_type,item_name,coins_amount,amount_cents,country,method_name,pay_currency,pay_amount,txn_id,customer_note,status,created_at,updated_at';

api.get('/orders', requireUser, (req, res) => {
  const orders = db.prepare(`SELECT ${ORDER_COLS} FROM orders WHERE user_id=? ORDER BY id DESC`).all(req.user.id);
  const ev = db.prepare('SELECT status,note,created_at FROM order_events WHERE order_id=? ORDER BY id');
  res.json(orders.map((o) => ({ ...o, events: ev.all(o.id) })));
});

api.post('/orders/:id/cancel', requireUser, (req, res) => {
  const id = Number(req.params.id);
  // the status check is part of the UPDATE, so a staff approval at the same moment cannot be overwritten
  const done = tx(() => {
    const r = db.prepare("UPDATE orders SET status='cancelled', updated_at=datetime('now') WHERE id=? AND user_id=? AND status='pending'").run(id, req.user.id);
    if (!r.changes) return false;
    db.prepare('INSERT INTO order_events(order_id,actor_id,status,note) VALUES(?,?,?,?)').run(id, req.user.id, 'cancelled', 'You cancelled this order.');
    return true;
  });
  if (!done) return bad(res, 'Only your own pending orders can be cancelled', 409);
  notifyOrderCancelledByPlayer(db.prepare('SELECT * FROM orders WHERE id=?').get(id));
  res.json({ ok: true });
});

function ownOrder(req, res) {
  const o = db.prepare('SELECT * FROM orders WHERE id=?').get(Number(req.params.id));
  if (!o || (o.user_id !== req.user.id && req.user.role !== 'admin')) { res.status(404).json({ error: 'Order not found' }); return null; }
  return o;
}

api.get('/orders/:id/screenshot', requireUser, (req, res) => {
  const o = ownOrder(req, res); if (!o) return;
  const file = o.screenshot ? path.join(UPLOAD_DIR, path.basename(o.screenshot)) : '';
  if (!file || !fs.existsSync(file)) return bad(res, 'File missing', 404);
  res.set({ 'Cache-Control': 'private, max-age=300', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'" });
  res.sendFile(file);
});

api.get('/orders/:id/invoice', requireUser, (req, res) => {
  const o = ownOrder(req, res); if (!o) return;
  if (req.user.role !== 'admin' && !['approved', 'completed'].includes(o.status))
    return bad(res, 'The invoice is available once your payment is verified', 403);
  const owner = db.prepare('SELECT email FROM users WHERE id=?').get(o.user_id);
  res.set({
    'Content-Type': 'text/html; charset=utf-8',
    'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'",
    'Cache-Control': 'private, no-store'
  });
  if (req.query.download) res.set('Content-Disposition', `attachment; filename="${o.invoice_no}.html"`);
  res.send(invoiceHtml(o, getSettings(), owner?.email));
});

/* ---------- coins ---------- */
api.get('/me/coins', requireUser, (req, res) => {
  res.json({
    balance: db.prepare('SELECT coins FROM users WHERE id=?').get(req.user.id).coins,
    ledger: db.prepare('SELECT delta,balance_after,reason,created_at FROM coin_ledger WHERE user_id=? ORDER BY id DESC LIMIT 100').all(req.user.id)
  });
});
