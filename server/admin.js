import express from 'express';
import bcrypt from 'bcryptjs';
import { db, tx, audit, adjustCoins, getSettings, SETTING_DEFAULTS } from './db.js';
import { requireAdmin, dropUserSessions } from './auth.js';
import { notifyOrderStatus, notifyStatus, sendTests } from './notify.js';
import { runBackup, lastBackup } from './backup.js';

export const admin = express.Router();
admin.use(requireAdmin);

const bad = (res, msg, code = 400) => res.status(code).json({ error: msg });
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
const num = (min, max) => (v) => {
  const n = Number(v);
  if (!Number.isFinite(n) || n < min || n > max) throw new Error(`Must be a number from ${min} to ${max}`);
  return n;
};
const hex = (v) => {
  if (!/^#[0-9a-f]{6}$/i.test(String(v))) throw new Error('Color must look like #aabbcc');
  return String(v).toLowerCase();
};
const flag = (v) => (v === true || v === 1 || v === '1' || v === 'true' ? 1 : 0);

/* ---------- stats ---------- */
admin.get('/stats', (_req, res) => {
  const one = (sql) => db.prepare(sql).get();
  res.json({
    pending: one("SELECT COUNT(*) c FROM orders WHERE status='pending'").c,
    approvedToday: one("SELECT COUNT(*) c FROM orders WHERE status IN ('approved','completed') AND date(updated_at)=date('now')").c,
    revenueCents: one("SELECT COALESCE(SUM(amount_cents),0) s FROM orders WHERE status IN ('approved','completed')").s,
    users: one("SELECT COUNT(*) c FROM users").c
  });
});

/* ---------- orders ---------- */
admin.get('/orders', (req, res) => {
  const where = [], args = [];
  if (['pending', 'approved', 'completed', 'rejected', 'cancelled'].includes(req.query.status)) { where.push('o.status=?'); args.push(req.query.status); }
  if (req.query.q) {
    where.push('(o.mc_username LIKE ? OR o.invoice_no LIKE ? OR o.txn_id LIKE ? OR u.username LIKE ?)');
    const q = `%${String(req.query.q).slice(0, 40)}%`;
    args.push(q, q, q, q);
  }
  res.json(db.prepare(`SELECT o.*, u.username account, u.email FROM orders o JOIN users u ON u.id=o.user_id
    ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY o.id DESC LIMIT 300`).all(...args));
});

admin.get('/orders/:id', (req, res) => {
  const o = db.prepare('SELECT o.*, u.username account, u.email FROM orders o JOIN users u ON u.id=o.user_id WHERE o.id=?').get(Number(req.params.id));
  if (!o) return bad(res, 'Order not found', 404);
  o.events = db.prepare(`SELECT e.status,e.note,e.created_at,u.username actor FROM order_events e LEFT JOIN users u ON u.id=e.actor_id WHERE e.order_id=? ORDER BY e.id`).all(o.id);
  res.json(o);
});

const FLOW = {
  pending: ['approved', 'rejected', 'cancelled'],
  approved: ['completed', 'rejected', 'cancelled'],
  completed: ['approved', 'rejected'],
  rejected: ['pending'],
  cancelled: ['pending']
};

admin.post('/orders/:id/status', (req, res) => {
  const status = String(req.body?.status || '');
  const note = String(req.body?.note || '').trim().slice(0, 500);
  try {
    tx(() => {
      const o = db.prepare('SELECT * FROM orders WHERE id=?').get(Number(req.params.id));
      if (!o) throw new Error('Order not found');
      if (!FLOW[o.status]?.includes(status)) throw new Error(`Cannot move an order from ${o.status} to ${status}`);
      if (status === 'rejected' && !note) throw new Error('Add a reason so the player knows why it was rejected');

      let credited = o.credited;
      const ledgerWanted = o.item_type === 'coins' && ['approved', 'completed'].includes(status);
      if (ledgerWanted && !credited) {
        adjustCoins(o.user_id, o.coins_amount, `Order ${o.invoice_no}: ${o.item_name}`, { orderId: o.id, adminId: req.user.id });
        credited = 1;
      } else if (!ledgerWanted && credited) {
        adjustCoins(o.user_id, -o.coins_amount, `Reversal for order ${o.invoice_no} (${status})`, { orderId: o.id, adminId: req.user.id });
        credited = 0;
      }
      db.prepare("UPDATE orders SET status=?, credited=?, updated_at=datetime('now') WHERE id=?").run(status, credited, o.id);
      db.prepare('INSERT INTO order_events(order_id,actor_id,status,note) VALUES(?,?,?,?)').run(o.id, req.user.id, status, note || defaultNote(status));
      audit(req.user, `order.${status}`, 'order', o.id, `${o.invoice_no} ${o.mc_username} ${o.item_name}${note ? ' | ' + note : ''}`);
    });
    notifyOrderStatus(Number(req.params.id), status, note || defaultNote(status));
    res.json({ ok: true });
  } catch (e) { bad(res, e.message); }
});

admin.get('/backup', (_req, res) => res.json(lastBackup()));
admin.post('/backup/run', async (req, res) => {
  audit(req.user, 'backup.manual', 'backup', '', 'started from the admin panel');
  try { res.json(await runBackup()); } catch (e) { bad(res, e.message); }
});

admin.get('/notifications', (_req, res) => res.json(notifyStatus()));
admin.post('/notifications/test', async (req, res) => {
  const to = String(req.body?.to || '').trim();
  if (to && !/^[^\s@]{1,64}@[^\s@]{1,255}\.[^\s@]{2,}$/.test(to)) return bad(res, 'Enter a valid email address');
  audit(req.user, 'notifications.test', 'settings', '', to || 'discord only');
  res.json(await sendTests(to));
});

function defaultNote(s) {
  return ({
    approved: 'Payment verified. Staff will deliver your purchase in game.',
    completed: 'Your purchase has been delivered.',
    rejected: 'Payment could not be verified.',
    cancelled: 'Order cancelled.',
    pending: 'Order reopened for review.'
  })[s] || '';
}

/* ---------- generic CRUD ---------- */
function crud(path, table, fields, orderBy, extraAudit = (r) => r.name || r.title) {
  const cols = Object.keys(fields);
  const clean = (body) => {
    const out = {};
    for (const c of cols) out[c] = fields[c](body?.[c]);
    return out;
  };
  admin.get(`/${path}`, (_req, res) => res.json(db.prepare(`SELECT * FROM ${table} ORDER BY ${orderBy}`).all()));
  admin.post(`/${path}`, (req, res) => {
    try {
      const v = clean(req.body);
      const r = db.prepare(`INSERT INTO ${table}(${cols.join(',')}) VALUES(${cols.map(() => '?').join(',')})`).run(...cols.map((c) => v[c]));
      audit(req.user, `${path}.create`, table, r.lastInsertRowid, extraAudit(v));
      res.json({ id: Number(r.lastInsertRowid) });
    } catch (e) { bad(res, e.message); }
  });
  admin.put(`/${path}/:id`, (req, res) => {
    try {
      const v = clean(req.body);
      const r = db.prepare(`UPDATE ${table} SET ${cols.map((c) => `${c}=?`).join(',')} WHERE id=?`).run(...cols.map((c) => v[c]), Number(req.params.id));
      if (!r.changes) return bad(res, 'Not found', 404);
      audit(req.user, `${path}.update`, table, req.params.id, `${extraAudit(v)} | ${JSON.stringify(v).slice(0, 600)}`);
      res.json({ ok: true });
    } catch (e) { bad(res, e.message); }
  });
  admin.delete(`/${path}/:id`, (req, res) => {
    const row = db.prepare(`SELECT * FROM ${table} WHERE id=?`).get(Number(req.params.id));
    if (!row) return bad(res, 'Not found', 404);
    db.prepare(`DELETE FROM ${table} WHERE id=?`).run(row.id);
    audit(req.user, `${path}.delete`, table, row.id, extraAudit(row));
    res.json({ ok: true });
  });
}

crud('ranks', 'ranks', {
  name: str(24, 1), color: hex, price_cents: int(0, 10_000_000), description: str(600), benefits: str(2000), sort: int(0, 9999), active: flag
}, 'sort,price_cents,id');
crud('packages', 'coin_packages', {
  name: str(40, 1), coins: int(1, 1_000_000_000), price_cents: int(0, 10_000_000), sort: int(0, 9999), active: flag
}, 'sort,price_cents,id');
crud('payment-methods', 'payment_methods', {
  name: str(40, 1), country: str(40, 1), currency: (v) => str(6, 2)(v).toUpperCase(), rate: num(0.0001, 1_000_000),
  account_label: str(40), account_value: str(300), instructions: str(1200), sort: int(0, 9999), active: flag
}, 'sort,id', (r) => `${r.name} (${r.country})`);
crud('announcements', 'announcements', { title: str(80, 1), body: str(1000), active: flag }, 'id DESC');

/* ---------- settings ---------- */
admin.get('/settings', (_req, res) => res.json(getSettings()));
admin.put('/settings', (req, res) => {
  const changed = [];
  try {
    tx(() => {
      for (const k of Object.keys(SETTING_DEFAULTS)) {
        if (req.body?.[k] === undefined) continue;
        const v = String(req.body[k]).trim().slice(0, 2000);
        if (/_url$|^dev_website$|_discord$|_whatsapp$/.test(k) && v && k !== 'order_whatsapp' && !/^https?:\/\//i.test(v)) throw new Error(`${k} must start with http:// or https://`);
        db.prepare('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').run(k, v);
        changed.push(k);
      }
    });
    audit(req.user, 'settings.update', 'settings', '', changed.join(', '));
    res.json({ ok: true });
  } catch (e) { bad(res, e.message); }
});

/* ---------- players & coins ---------- */
admin.get('/users', (req, res) => {
  const q = `%${String(req.query.q || '').slice(0, 32)}%`;
  res.json(db.prepare(`SELECT id,username,email,role,coins,banned,created_at,
    (SELECT COUNT(*) FROM orders WHERE user_id=users.id) orders FROM users
    WHERE username LIKE ? OR email LIKE ? ORDER BY id DESC LIMIT 100`).all(q, q));
});

admin.get('/users/:id', (req, res) => {
  const u = db.prepare('SELECT id,username,email,role,coins,banned,created_at FROM users WHERE id=?').get(Number(req.params.id));
  if (!u) return bad(res, 'Not found', 404);
  u.ledger = db.prepare(`SELECT l.delta,l.balance_after,l.reason,l.created_at,a.username admin FROM coin_ledger l
    LEFT JOIN users a ON a.id=l.admin_id WHERE l.user_id=? ORDER BY l.id DESC LIMIT 100`).all(u.id);
  u.orderList = db.prepare('SELECT id,invoice_no,item_name,amount_cents,status,created_at FROM orders WHERE user_id=? ORDER BY id DESC LIMIT 50').all(u.id);
  res.json(u);
});

admin.post('/users/:id/coins', (req, res) => {
  try {
    const mode = req.body?.mode;
    const amount = int(0, 1_000_000_000)(req.body?.amount);
    const reason = str(200)(req.body?.reason) || 'Admin adjustment';
    const next = tx(() => {
      const u = db.prepare('SELECT coins,username FROM users WHERE id=?').get(Number(req.params.id));
      if (!u) throw new Error('Player not found');
      let delta;
      if (mode === 'add') delta = amount;
      else if (mode === 'remove') delta = -amount;
      else if (mode === 'set') delta = amount - u.coins;
      else throw new Error('Unknown mode');
      const bal = adjustCoins(Number(req.params.id), delta, mode === 'set' ? `Balance set to ${amount}: ${reason}` : reason, { adminId: req.user.id });
      audit(req.user, `coins.${mode}`, 'user', req.params.id, `${u.username}: ${delta >= 0 ? '+' : ''}${delta} → ${bal} | ${reason}`);
      return bal;
    });
    res.json({ balance: next });
  } catch (e) { bad(res, e.message); }
});

admin.put('/users/:id', (req, res) => {
  const id = Number(req.params.id);
  const u = db.prepare('SELECT * FROM users WHERE id=?').get(id);
  if (!u) return bad(res, 'Not found', 404);
  if (id === req.user.id && (req.body?.banned || (req.body?.role && req.body.role !== 'admin'))) return bad(res, 'You cannot lock yourself out');
  const role = req.body?.role === 'admin' ? 'admin' : 'user';
  const banned = flag(req.body?.banned);
  db.prepare('UPDATE users SET role=?, banned=? WHERE id=?').run(role, banned, id);
  if (banned || role !== u.role) dropUserSessions(id);
  audit(req.user, 'user.update', 'user', id, `${u.username}: role=${role} banned=${banned}`);
  res.json({ ok: true });
});

admin.post('/users/:id/password', (req, res) => {
  const pw = String(req.body?.password || '');
  if (pw.length < 8 || pw.length > 72) return bad(res, 'Password must be 8 to 72 characters');
  const u = db.prepare('SELECT username FROM users WHERE id=?').get(Number(req.params.id));
  if (!u) return bad(res, 'Not found', 404);
  db.prepare('UPDATE users SET pass_hash=? WHERE id=?').run(bcrypt.hashSync(pw, 11), Number(req.params.id));
  dropUserSessions(Number(req.params.id));
  audit(req.user, 'user.password_reset', 'user', req.params.id, u.username);
  res.json({ ok: true });
});

/* ---------- history ---------- */
admin.get('/ledger', (req, res) => {
  const q = `%${String(req.query.q || '').slice(0, 32)}%`;
  res.json(db.prepare(`SELECT l.*, u.username, a.username admin FROM coin_ledger l JOIN users u ON u.id=l.user_id
    LEFT JOIN users a ON a.id=l.admin_id WHERE u.username LIKE ? ORDER BY l.id DESC LIMIT 200`).all(q));
});
admin.get('/audit', (_req, res) => res.json(db.prepare('SELECT * FROM audit_log ORDER BY id DESC LIMIT 300').all()));
