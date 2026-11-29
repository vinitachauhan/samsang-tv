import fsp from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { storage } from './storage.service.js';

export const UPLOAD_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../uploads');

// Uploaded images / ad videos are written to server/uploads first (FFmpeg needs a local file).
// With STORAGE_DRIVER=s3 they are also copied to the bucket under "uploads/", because hosts
// such as Render wipe the local disk on every deploy. Public URLs stay /uploads/<rel>.

const toKey = (rel) => `uploads/${rel.split(path.sep).join('/')}`;

export async function persistUpload(rel) {
  if (storage.name !== 's3') return;
  await storage.putBuffer(toKey(rel), await fsp.readFile(path.join(UPLOAD_ROOT, rel)));
}

export async function removeUpload(rel) {
  await fsp.rm(path.join(UPLOAD_ROOT, rel), { force: true });
  if (storage.name === 's3') await storage.removeFile(toKey(rel)).catch(() => {});
}

// Fallback for /uploads/* when the file is not on local disk: redirect to a short-lived
// presigned bucket URL. Only plain relative paths are accepted.
export async function uploadsFromBucket(req, res, next) {
  if (storage.name !== 's3' || !['GET', 'HEAD'].includes(req.method)) return next();
  const rel = decodeURIComponent(req.path).replace(/^\/+/, '');
  if (!/^[a-z0-9/_.-]+$/i.test(rel) || rel.includes('..')) return next();
  try {
    res.set('Cache-Control', 'public, max-age=3000');
    return res.redirect(302, await storage.signedUrl(`uploads/${rel}`, 3600));
  } catch (err) {
    return next(err);
  }
}
