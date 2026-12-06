/**
 * Restore from Cloudflare R2. Stop the site first.
 *   node scripts/restore.js            restore the newest snapshot and any missing screenshots
 *   node scripts/restore.js <db-key>   restore a specific snapshot, e.g. db/bubblemc-2026-12-06T08-00-00-000Z.db.gz
 * Refuses to overwrite an existing database unless you pass --force.
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { r2Configured, listKeys, downloadTo } from '../server/r2.js';

const force = process.argv.includes('--force');
const wanted = process.argv.slice(2).find((a) => !a.startsWith('--'));
const DATA = process.env.DATA_DIR || path.resolve('data');
const dbFile = path.join(DATA, 'bubblemc.db');

if (!r2Configured()) { console.error('Set the R2_* environment variables first (see README).'); process.exit(1); }
if (fs.existsSync(dbFile) && !force) { console.error(`${dbFile} already exists. Move it away or pass --force.`); process.exit(1); }

const snaps = (await listKeys('db/')).sort();
if (!snaps.length) { console.error('No snapshots found in the bucket.'); process.exit(1); }
const key = wanted || snaps[snaps.length - 1];
if (!snaps.includes(key)) { console.error(`Snapshot not found: ${key}`); process.exit(1); }

const tmp = path.join(DATA, 'restore.tmp.gz');
await downloadTo(key, tmp);
fs.mkdirSync(DATA, { recursive: true });
for (const ext of ['', '-wal', '-shm']) fs.rmSync(dbFile + ext, { force: true });
fs.writeFileSync(dbFile, zlib.gunzipSync(fs.readFileSync(tmp)));
fs.rmSync(tmp);
console.log(`Database restored from ${key}`);

let n = 0;
for (const k of await listKeys('uploads/')) {
  const dest = path.join(DATA, 'uploads', path.basename(k));
  if (fs.existsSync(dest)) continue;
  await downloadTo(k, dest); n++;
}
console.log(`${n} screenshots restored. Start the site again.`);
