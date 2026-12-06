-- D1 schema for the Cloudflare Worker version. Safe to run more than once.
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
CREATE TABLE IF NOT EXISTS announcements(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  body TEXT NOT NULL DEFAULT '',
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY, value TEXT NOT NULL DEFAULT '');
CREATE TABLE IF NOT EXISTS audit_log(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  admin_name TEXT NOT NULL DEFAULT '',
  action TEXT NOT NULL,
  target_type TEXT NOT NULL DEFAULT '',
  target_id TEXT NOT NULL DEFAULT '',
  details TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS sessions(token_hash TEXT PRIMARY KEY, expires_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS login_fails(ip TEXT NOT NULL, at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS idx_login_fails ON login_fails(ip, at);

-- starter content (only when the tables are empty)
INSERT INTO ranks(name,color,price_cents,description,benefits,sort)
SELECT * FROM (
  SELECT 'KNIGHT','#9db0c4',399,'Edit this rank description and its benefits in the admin panel.','Benefit one'||char(10)||'Benefit two',1 UNION ALL
  SELECT 'LORD','#62d26f',799,'Edit this rank description and its benefits in the admin panel.','Benefit one'||char(10)||'Benefit two',2 UNION ALL
  SELECT 'PALADIN','#4cc3f0',1599,'Edit this rank description and its benefits in the admin panel.','Benefit one'||char(10)||'Benefit two',3 UNION ALL
  SELECT 'DUKE','#b58bff',2199,'Edit this rank description and its benefits in the admin panel.','Benefit one'||char(10)||'Benefit two',4 UNION ALL
  SELECT 'KING','#ffb83d',2999,'Edit this rank description and its benefits in the admin panel.','Benefit one'||char(10)||'Benefit two',5
) WHERE NOT EXISTS (SELECT 1 FROM ranks);
INSERT INTO coin_packages(name,coins,price_cents,sort)
SELECT * FROM (
  SELECT 'Starter pouch',1000,199,1 UNION ALL SELECT 'Small chest',5000,799,2 UNION ALL
  SELECT 'Large chest',12000,1599,3 UNION ALL SELECT 'Vault',30000,3499,4
) WHERE NOT EXISTS (SELECT 1 FROM coin_packages);
