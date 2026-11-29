import crypto from 'node:crypto';
import { config } from '../config/env.js';

// Signed, expiring media tokens. The token sits in the URL *path*
// (/media/<token>/master.m3u8) so the relative segment / playlist URLs inside the HLS
// manifests automatically carry it as well.
const sign = (data) => crypto.createHmac('sha256', config.MEDIA_SIGNING_SECRET).update(data).digest('base64url');

export function createMediaToken(videoKey, ttlSeconds = config.MEDIA_URL_TTL_SECONDS) {
  const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
  const payload = Buffer.from(`${videoKey}.${exp}`).toString('base64url');
  return { token: `${payload}.${sign(payload)}`, expiresAt: new Date(exp * 1000) };
}

export function verifyMediaToken(token) {
  const [payload, sig] = String(token).split('.');
  if (!payload || !sig) return null;
  const expected = sign(payload);
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  const [videoKey, exp] = Buffer.from(payload, 'base64url').toString().split('.');
  if (!videoKey || !(Number(exp) > Date.now() / 1000)) return null;
  return { videoKey, exp: Number(exp) };
}
