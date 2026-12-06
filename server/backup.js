/**
 * Backups to Cloudflare R2. Nothing is kept on the server's disk:
 *  - the database is snapshotted to a temp file, gzipped, uploaded, and the temp file is deleted
 *  - payment screenshots are uploaded once each (their names are random and never change)
 *  - old database snapshots beyond the newest KEEP are deleted from the bucket
 * Keep the bucket private: it holds customer emails and payment screenshots.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { db, audit, UPLOAD_DIR } from './db.js';
import { r2Configured, listKeys, putBuffer, deleteKeys } from './r2.js';

const KEEP = Number(process.env.BACKUP_KEEP) || 30;
const INTERVAL_H = Number(process.env.BACKUP_EVERY_HOURS) || 24;

export const backupConfigured = r2Configured;
let running = false;

export async function runBackup() {
  if (!r2Configured()) throw new Error('Backups are not configured');
  if (running) throw new Error('A backup is already running');
  running = true;
  const started = Date.now();
  const tmp = path.join(os.tmpdir(), `bubblemc-snap-${process.pid}-${started}.db`);
  try {
    // 1. consistent snapshot of the live database, compressed, uploaded, then removed
    db.exec(`VACUUM INTO '${tmp.replace(/'/g, "''")}'`);
    const gz = zlib.gzipSync(fs.readFileSync(tmp));
    const dbKey = `db/bubblemc-${new Date().toISOString().replace(/[:.]/g, '-')}.db.gz`;
    await putBuffer(dbKey, gz, 'application/gzip');

    // 2. screenshots not in the bucket yet
    const have = new Set(await listKeys('uploads/'));
    let uploaded = 0;
    for (const f of fs.existsSync(UPLOAD_DIR) ? fs.readdirSync(UPLOAD_DIR) : []) {
      if (have.has(`uploads/${f}`)) continue;
      await putBuffer(`uploads/${f}`, fs.readFileSync(path.join(UPLOAD_DIR, f)));
      uploaded++;
    }

    // 3. keep only the newest KEEP database snapshots
    const snaps = (await listKeys('db/')).sort();
    const old = snaps.slice(0, Math.max(0, snaps.length - KEEP));
    await deleteKeys(old);

    const detail = `${dbKey} (${(gz.length / 1024).toFixed(0)} KB), ${uploaded} new screenshots, ${old.length} old snapshots removed`;
    audit(null, 'backup.ok', 'backup', '', detail);
    return { ok: true, detail };
  } catch (e) {
    audit(null, 'backup.failed', 'backup', '', e.message);
    console.error('[backup] failed:', e.message);
    throw e;
  } finally {
    fs.rmSync(tmp, { force: true });
    running = false;
  }
}

export function lastBackup() {
  const last = db.prepare("SELECT action,details,created_at FROM audit_log WHERE action IN ('backup.ok','backup.failed') ORDER BY id DESC LIMIT 1").get();
  const ok = db.prepare("SELECT created_at FROM audit_log WHERE action='backup.ok' ORDER BY id DESC LIMIT 1").get();
  return { configured: r2Configured(), last: last || null, lastOkAt: ok?.created_at || null, everyHours: INTERVAL_H, keep: KEEP };
}

/** Checks hourly and runs a backup when the last successful one is older than the interval. */
export function startBackupSchedule() {
  if (!r2Configured()) return;
  const due = () => {
    const ok = db.prepare("SELECT created_at FROM audit_log WHERE action='backup.ok' ORDER BY id DESC LIMIT 1").get();
    return !ok || Date.now() - new Date(ok.created_at.replace(' ', 'T') + 'Z').getTime() > INTERVAL_H * 3600_000;
  };
  const tick = () => { if (due()) runBackup().catch(() => {}); };
  setTimeout(tick, 30_000).unref();
  setInterval(tick, 3600_000).unref();
}
