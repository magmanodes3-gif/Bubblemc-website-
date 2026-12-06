import crypto from 'node:crypto';
import { db } from './db.js';

const COOKIE = 'bmc_sid';
const TTL_MS = 1000 * 60 * 60 * 24 * 14;
const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');

function readCookie(req, name) {
  const raw = req.headers.cookie || '';
  for (const part of raw.split(';')) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i).trim() === name) return decodeURIComponent(part.slice(i + 1).trim());
  }
  return null;
}

export function startSession(req, res, userId) {
  const token = crypto.randomBytes(32).toString('base64url');
  db.prepare('INSERT INTO sessions(token_hash,user_id,expires_at) VALUES(?,?,?)').run(sha(token), userId, Date.now() + TTL_MS);
  const secure = req.secure || req.headers['x-forwarded-proto'] === 'https';
  res.setHeader('Set-Cookie', `${COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${TTL_MS / 1000}${secure ? '; Secure' : ''}`);
}

export function endSession(req, res) {
  const t = readCookie(req, COOKIE);
  if (t) db.prepare('DELETE FROM sessions WHERE token_hash=?').run(sha(t));
  res.setHeader('Set-Cookie', `${COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`);
}

export function dropUserSessions(userId) {
  db.prepare('DELETE FROM sessions WHERE user_id=?').run(userId);
}

export function attachUser(req, _res, next) {
  req.user = null;
  const t = readCookie(req, COOKIE);
  if (t) {
    const row = db.prepare(`SELECT u.id,u.username,u.email,u.role,u.coins,u.banned,u.created_at,s.expires_at
      FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=?`).get(sha(t));
    if (row && row.expires_at > Date.now() && !row.banned) req.user = row;
    else if (row) db.prepare('DELETE FROM sessions WHERE token_hash=?').run(sha(t));
  }
  next();
}

export const requireUser = (req, res, next) =>
  req.user ? next() : res.status(401).json({ error: 'Please log in first' });

export const requireAdmin = (req, res, next) =>
  req.user?.role === 'admin' ? next() : res.status(req.user ? 403 : 401).json({ error: 'Admin access required' });

/** Mutations must carry a custom header, which browsers will not send cross-site without CORS approval. */
export function csrfGuard(req, res, next) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  if (req.headers['x-requested-with'] !== 'bubblemc') return res.status(403).json({ error: 'Blocked request' });
  next();
}

export function publicUser(u) {
  return u && { id: u.id, username: u.username, email: u.email, role: u.role, coins: u.coins, created_at: u.created_at };
}

setInterval(() => db.prepare('DELETE FROM sessions WHERE expires_at<?').run(Date.now()), 3600_000).unref();
