import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';

export const DATA_DIR = process.env.DATA_DIR || path.resolve('data');
export const UPLOAD_DIR = path.join(DATA_DIR, 'uploads');
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

export const db = new DatabaseSync(path.join(DATA_DIR, 'bubblemc.db'));
db.exec('PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;');

db.exec(`
CREATE TABLE IF NOT EXISTS users(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL UNIQUE COLLATE NOCASE,
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  pass_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'user',
  coins INTEGER NOT NULL DEFAULT 0,
  banned INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS sessions(
  token_hash TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS password_resets(
  token_hash TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS ranks(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  color TEXT NOT NULL DEFAULT '#9fb3c8',
  price_cents INTEGER NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  benefits TEXT NOT NULL DEFAULT '',
  sort INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE IF NOT EXISTS coin_packages(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  coins INTEGER NOT NULL,
  price_cents INTEGER NOT NULL,
  sort INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE IF NOT EXISTS payment_methods(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  country TEXT NOT NULL,
  currency TEXT NOT NULL DEFAULT 'USD',
  rate REAL NOT NULL DEFAULT 1,
  account_label TEXT NOT NULL DEFAULT '',
  account_value TEXT NOT NULL DEFAULT '',
  instructions TEXT NOT NULL DEFAULT '',
  sort INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE IF NOT EXISTS orders(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  invoice_no TEXT,
  user_id INTEGER NOT NULL REFERENCES users(id),
  mc_username TEXT NOT NULL,
  item_type TEXT NOT NULL,
  item_id INTEGER NOT NULL,
  item_name TEXT NOT NULL,
  coins_amount INTEGER NOT NULL DEFAULT 0,
  amount_cents INTEGER NOT NULL,
  country TEXT NOT NULL,
  method_id INTEGER,
  method_name TEXT NOT NULL,
  pay_currency TEXT NOT NULL,
  pay_amount REAL NOT NULL,
  txn_id TEXT NOT NULL,
  screenshot TEXT NOT NULL,
  customer_note TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending',
  credited INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_orders_user ON orders(user_id);
CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status);
CREATE TABLE IF NOT EXISTS order_events(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  actor_id INTEGER,
  status TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS coin_ledger(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  delta INTEGER NOT NULL,
  balance_after INTEGER NOT NULL,
  reason TEXT NOT NULL DEFAULT '',
  order_id INTEGER,
  admin_id INTEGER,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS audit_log(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  admin_id INTEGER,
  admin_name TEXT NOT NULL DEFAULT '',
  action TEXT NOT NULL,
  target_type TEXT NOT NULL DEFAULT '',
  target_id TEXT NOT NULL DEFAULT '',
  details TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS announcements(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  body TEXT NOT NULL DEFAULT '',
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS settings(
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL DEFAULT ''
);
`);

export function tx(fn) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const r = fn();
    db.exec('COMMIT');
    return r;
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}

/* ---------- settings ---------- */
export const SETTING_DEFAULTS = {
  server_name: 'BubbleMC',
  server_ip: 'bubblemc.xyz',
  server_port: '19106',
  store_dns: 'store.bubblemc.xyz',
  discord_url: 'https://discord.gg/kj8Fq846me',
  hero_title: 'Play on BubbleMC',
  hero_sub: 'Join with the address below, then support the server with a rank or coins. Every purchase is checked by a staff member.',
  store_note: 'Orders are placed on WhatsApp. Staff send the payment details, check your payment and deliver by hand in game. There is no automatic payment or delivery.',
  order_whatsapp: '',
  zeyroncloud_url: 'https://zeyroncloud.com',
  zeyroncloud_whatsapp: 'https://wa.me/923421067658',
  zeyroncloud_discord: 'https://discord.gg/gKhmgTuwfq',
  hosting_features: [
    'Minecraft, game and Discord bot hosting',
    'Servers in Mumbai, Dubai, Riyadh, Singapore and Frankfurt',
    'Pay with UPI, JazzCash, EasyPaisa or card',
    'Plans start at $0.50 per GB of RAM, see ZeyronCloud for current pricing'
  ].join('\n'),
  dev_whatsapp: 'https://wa.me/923421067658',
  dev_discord: 'https://discord.gg/gKhmgTuwfq',
  dev_website: '',
  footer_note: ''
};
export function getSettings() {
  const out = { ...SETTING_DEFAULTS };
  for (const r of db.prepare('SELECT key,value FROM settings').all()) {
    if (r.key in SETTING_DEFAULTS) out[r.key] = r.value;
  }
  return out;
}

/* ---------- audit ---------- */
export function audit(admin, action, type = '', id = '', details = '') {
  db.prepare('INSERT INTO audit_log(admin_id,admin_name,action,target_type,target_id,details) VALUES(?,?,?,?,?,?)')
    .run(admin?.id ?? null, admin?.username ?? 'system', action, type, String(id), String(details).slice(0, 1000));
}

/* ---------- coins ---------- */
export function adjustCoins(userId, delta, reason, { orderId = null, adminId = null } = {}) {
  const u = db.prepare('SELECT coins FROM users WHERE id=?').get(userId);
  if (!u) throw new Error('User not found');
  const next = u.coins + delta;
  if (next < 0) throw new Error('Balance cannot go below zero');
  db.prepare('UPDATE users SET coins=? WHERE id=?').run(next, userId);
  db.prepare('INSERT INTO coin_ledger(user_id,delta,balance_after,reason,order_id,admin_id) VALUES(?,?,?,?,?,?)')
    .run(userId, delta, next, reason, orderId, adminId);
  return next;
}

/* ---------- seed ---------- */
const count = (t) => db.prepare(`SELECT COUNT(*) c FROM ${t}`).get().c;

if (count('ranks') === 0) {
  const ins = db.prepare('INSERT INTO ranks(name,color,price_cents,description,benefits,sort) VALUES(?,?,?,?,?,?)');
  const ph = 'Edit this rank description and its benefits in the admin panel.';
  ins.run('KNIGHT', '#9db0c4', 399, ph, 'Benefit one\nBenefit two', 1);
  ins.run('LORD', '#62d26f', 799, ph, 'Benefit one\nBenefit two', 2);
  ins.run('PALADIN', '#4cc3f0', 1599, ph, 'Benefit one\nBenefit two', 3);
  ins.run('DUKE', '#b58bff', 2199, ph, 'Benefit one\nBenefit two', 4);
  ins.run('KING', '#ffb83d', 2999, ph, 'Benefit one\nBenefit two', 5);
}
if (count('coin_packages') === 0) {
  const ins = db.prepare('INSERT INTO coin_packages(name,coins,price_cents,sort) VALUES(?,?,?,?)');
  ins.run('Starter pouch', 1000, 199, 1);
  ins.run('Small chest', 5000, 799, 2);
  ins.run('Large chest', 12000, 1599, 3);
  ins.run('Vault', 30000, 3499, 4);
}
if (count('payment_methods') === 0) {
  const ins = db.prepare('INSERT INTO payment_methods(name,country,currency,rate,account_label,account_value,instructions,sort) VALUES(?,?,?,?,?,?,?,?)');
  ins.run('JazzCash', 'Pakistan', 'PKR', 280, 'JazzCash number', '', 'Send the exact amount from your JazzCash app, then enter the transaction ID and upload a screenshot of the receipt.', 1);
  ins.run('UPI', 'India', 'INR', 84, 'UPI ID', '', 'Pay the exact amount to the UPI ID above, then enter the UTR / transaction ID and upload a screenshot.', 2);
  ins.run('Bank transfer', 'UAE', 'AED', 3.67, 'IBAN / account', '', 'Transfer the exact amount, then enter the reference number and upload the transfer receipt.', 3);
  ins.run('Contact staff', 'Other countries', 'USD', 1, 'Contact', '', 'Open a ticket on Discord to get payment instructions for your country, then submit your transaction ID and screenshot here.', 4);
}

/* ---------- first admin ---------- */
if (!db.prepare("SELECT 1 FROM users WHERE role='admin'").get()) {
  const username = process.env.BUBBLEMC_ADMIN_USER || 'admin';
  const given = process.env.BUBBLEMC_ADMIN_PASS;
  const password = given || crypto.randomBytes(12).toString('base64url');
  db.prepare('INSERT INTO users(username,email,pass_hash,role) VALUES(?,?,?,?)')
    .run(username, `${username}@admin.local`, bcrypt.hashSync(password, 12), 'admin');
  if (!given) {
    fs.writeFileSync(path.join(DATA_DIR, 'FIRST-ADMIN-LOGIN.txt'),
      `username: ${username}\npassword: ${password}\n\nLog in, change the password, then delete this file.\n`);
    console.log(`\n  First admin created. Credentials saved to data/FIRST-ADMIN-LOGIN.txt\n`);
  } else {
    console.log(`\n  First admin "${username}" created from BUBBLEMC_ADMIN_PASS.\n`);
  }
}
