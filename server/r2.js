/** Cloudflare R2 (S3 compatible) helpers. No database access, so restore scripts can use it safely. */
import fs from 'node:fs';
import path from 'node:path';
import {
  S3Client, PutObjectCommand, DeleteObjectsCommand, GetObjectCommand, paginateListObjectsV2
} from '@aws-sdk/client-s3';

const { R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET, R2_ENDPOINT } = process.env;

export const r2Configured = () =>
  !!(R2_ACCESS_KEY_ID && R2_SECRET_ACCESS_KEY && R2_BUCKET && (R2_ACCOUNT_ID || R2_ENDPOINT));

let client = null;
function s3() {
  if (!client) {
    client = new S3Client({
      region: 'auto',
      endpoint: R2_ENDPOINT || `https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
      forcePathStyle: true,
      credentials: { accessKeyId: R2_ACCESS_KEY_ID, secretAccessKey: R2_SECRET_ACCESS_KEY },
      // R2 does not accept the SDK's default extra checksums
      requestChecksumCalculation: 'WHEN_REQUIRED',
      responseChecksumValidation: 'WHEN_REQUIRED'
    });
  }
  return client;
}

export async function listKeys(prefix) {
  const out = [];
  for await (const page of paginateListObjectsV2({ client: s3() }, { Bucket: R2_BUCKET, Prefix: prefix })) {
    for (const o of page.Contents || []) out.push(o.Key);
  }
  return out;
}

export const putBuffer = (Key, Body, ContentType) =>
  s3().send(new PutObjectCommand({ Bucket: R2_BUCKET, Key, Body, ContentLength: Body.length, ContentType }));

export async function deleteKeys(keys) {
  for (let i = 0; i < keys.length; i += 1000) {
    await s3().send(new DeleteObjectsCommand({ Bucket: R2_BUCKET, Delete: { Objects: keys.slice(i, i + 1000).map((Key) => ({ Key })), Quiet: true } }));
  }
}

export async function downloadTo(key, file) {
  const r = await s3().send(new GetObjectCommand({ Bucket: R2_BUCKET, Key: key }));
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, Buffer.from(await r.Body.transformToByteArray()));
}
