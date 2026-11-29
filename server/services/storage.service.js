import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { config } from '../config/env.js';

// One interface for both drivers:
//   putDir(localDir, prefix)  upload a whole processed folder
//   open(key)                 -> { stream, size } (local) | null
//   signedUrl(key, ttl)       -> presigned GET URL (s3) | null
//   readText(key)             small files such as .m3u8 playlists
//   remove(prefix)
//   removeFile(key)

export const LOCAL_MEDIA_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../media-store');

export const CONTENT_TYPES = {
  '.m3u8': 'application/vnd.apple.mpegurl',
  '.ts': 'video/mp2t',
  '.m4s': 'video/iso.segment',
  '.mp4': 'video/mp4',
  '.vtt': 'text/vtt; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.webm': 'video/webm',
};
export const contentTypeOf = (key) => CONTENT_TYPES[path.extname(key).toLowerCase()] ?? 'application/octet-stream';

async function* walk(dir) {
  for (const entry of await fsp.readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) yield* walk(full);
    else yield full;
  }
}

// ---------------------------------------------------------------- local driver
const safeLocalPath = (key) => {
  const full = path.resolve(LOCAL_MEDIA_ROOT, key);
  if (!full.startsWith(LOCAL_MEDIA_ROOT + path.sep)) throw new Error('Invalid media key');
  return full;
};

const localDriver = {
  name: 'local',
  async putDir(localDir, prefix) {
    const dest = safeLocalPath(prefix);
    await fsp.rm(dest, { recursive: true, force: true });
    await fsp.mkdir(path.dirname(dest), { recursive: true });
    await fsp.cp(localDir, dest, { recursive: true });
    let size = 0;
    for await (const f of walk(dest)) size += (await fsp.stat(f)).size;
    return size;
  },
  async open(key) {
    const full = safeLocalPath(key);
    const stat = await fsp.stat(full).catch(() => null);
    if (!stat?.isFile()) return null;
    return { size: stat.size, createStream: (opts) => fs.createReadStream(full, opts) };
  },
  async readText(key) {
    return fsp.readFile(safeLocalPath(key), 'utf8').catch(() => null);
  },
  signedUrl: async () => null,
  async putBuffer(key, body) {
    const full = safeLocalPath(key);
    await fsp.mkdir(path.dirname(full), { recursive: true });
    await fsp.writeFile(full, body);
  },
  async remove(prefix) {
    await fsp.rm(safeLocalPath(prefix), { recursive: true, force: true });
  },
  async removeFile(key) {
    await fsp.rm(safeLocalPath(key), { force: true });
  },
};

// ---------------------------------------------------------------- s3 / R2 driver
let s3Cache;
async function s3() {
  if (s3Cache) return s3Cache;
  const sdk = await import('@aws-sdk/client-s3');
  const { getSignedUrl } = await import('@aws-sdk/s3-request-presigner');
  const client = new sdk.S3Client({
    region: config.S3_REGION,
    endpoint: config.S3_ENDPOINT || undefined,
    forcePathStyle: !!config.S3_ENDPOINT,
    credentials: { accessKeyId: config.S3_ACCESS_KEY_ID, secretAccessKey: config.S3_SECRET_ACCESS_KEY },
  });
  s3Cache = { sdk, client, getSignedUrl };
  return s3Cache;
}

const s3Driver = {
  name: 's3',
  async putDir(localDir, prefix) {
    const { sdk, client } = await s3();
    let size = 0;
    for await (const file of walk(localDir)) {
      const key = `${prefix}/${path.relative(localDir, file).split(path.sep).join('/')}`;
      const body = await fsp.readFile(file);
      size += body.length;
      const immutable = !key.endsWith('.m3u8');
      await client.send(new sdk.PutObjectCommand({
        Bucket: config.S3_BUCKET, Key: key, Body: body, ContentType: contentTypeOf(key),
        CacheControl: immutable ? 'public, max-age=31536000, immutable' : 'public, max-age=60',
      }));
    }
    return size;
  },
  open: async () => null,
  async readText(key) {
    const { sdk, client } = await s3();
    try {
      const r = await client.send(new sdk.GetObjectCommand({ Bucket: config.S3_BUCKET, Key: key }));
      return await r.Body.transformToString();
    } catch {
      return null;
    }
  },
  async putBuffer(key, body) {
    const { sdk, client } = await s3();
    await client.send(new sdk.PutObjectCommand({
      Bucket: config.S3_BUCKET, Key: key, Body: body, ContentType: contentTypeOf(key),
      CacheControl: key.endsWith('.m3u8') ? 'public, max-age=60' : 'public, max-age=31536000, immutable',
    }));
  },
  async signedUrl(key, ttl = 300) {
    const { sdk, client, getSignedUrl } = await s3();
    return getSignedUrl(client, new sdk.GetObjectCommand({ Bucket: config.S3_BUCKET, Key: key }), { expiresIn: ttl });
  },
  async remove(prefix) {
    const { sdk, client } = await s3();
    let token;
    do {
      const list = await client.send(new sdk.ListObjectsV2Command({ Bucket: config.S3_BUCKET, Prefix: `${prefix}/`, ContinuationToken: token }));
      const objects = (list.Contents ?? []).map((o) => ({ Key: o.Key }));
      if (objects.length) await client.send(new sdk.DeleteObjectsCommand({ Bucket: config.S3_BUCKET, Delete: { Objects: objects } }));
      token = list.IsTruncated ? list.NextContinuationToken : undefined;
    } while (token);
  },
  async removeFile(key) {
    const { sdk, client } = await s3();
    await client.send(new sdk.DeleteObjectCommand({ Bucket: config.S3_BUCKET, Key: key }));
  },
};

export const storageFor = (name) => (name === 's3' ? s3Driver : localDriver);
export const storage = storageFor(config.STORAGE_DRIVER);

// Total bytes in a local folder (used for storage stats)
export async function dirSize(dir) {
  let size = 0;
  try {
    for await (const f of walk(dir)) size += (await fsp.stat(f)).size;
  } catch { /* missing folder */ }
  return size;
}
