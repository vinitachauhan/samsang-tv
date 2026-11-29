import multer from 'multer';
import { ApiError } from '../utils/ApiError.js';

const MAX_AVATAR_BYTES = 2 * 1024 * 1024;

// Detect the real file type from its first bytes - never trust the client's mimetype alone.
export function sniffImageType(buf) {
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'jpg';
  if (buf.length >= 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png';
  if (buf.length >= 12 && buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') return 'webp';
  return null;
}

export const avatarUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_AVATAR_BYTES, files: 1 },
  fileFilter(req, file, cb) {
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.mimetype)) {
      return cb(ApiError.badRequest('Only JPG, PNG or WEBP images are allowed'));
    }
    return cb(null, true);
  },
}).single('avatar');

// ---- Admin uploads ---------------------------------------------------------------
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import crypto from 'node:crypto';

const MAX_VIDEO_MB = Number(process.env.MAX_VIDEO_UPLOAD_MB) || 4096;
const UPLOAD_TMP = path.join(os.tmpdir(), 'stv-uploads');
fs.mkdirSync(UPLOAD_TMP, { recursive: true });

const VIDEO_EXT = new Set(['.mp4', '.mov', '.mkv', '.webm', '.avi', '.m4v', '.mpg', '.mpeg', '.ts']);

// Video goes to a temp file on disk (never into memory); the real format check is done by
// FFmpeg probing the file before it is queued. Subtitles: up to 5 small .vtt files.
export const videoUpload = multer({
  storage: multer.diskStorage({
    destination: UPLOAD_TMP,
    filename: (req, file, cb) => cb(null, `${crypto.randomBytes(12).toString('hex')}${path.extname(file.originalname).toLowerCase().slice(0, 6)}`),
  }),
  limits: { fileSize: MAX_VIDEO_MB * 1024 * 1024, files: 6, fields: 30 },
  fileFilter(req, file, cb) {
    const ext = path.extname(file.originalname).toLowerCase();
    if (file.fieldname === 'video') {
      if (!VIDEO_EXT.has(ext)) return cb(ApiError.badRequest(`Video format not allowed: ${ext || 'unknown'}`));
      return cb(null, true);
    }
    if (file.fieldname === 'subtitles') {
      if (ext !== '.vtt') return cb(ApiError.badRequest('Subtitles must be .vtt (WebVTT) files'));
      return cb(null, true);
    }
    return cb(ApiError.badRequest(`Unexpected file field: ${file.fieldname}`));
  },
}).fields([{ name: 'video', maxCount: 1 }, { name: 'subtitles', maxCount: 5 }]);

export const MAX_VIDEO_UPLOAD_MB = MAX_VIDEO_MB;

// Posters / banners / thumbnails (max 5 MB, JPG / PNG / WEBP, checked by magic bytes later)
export const imageUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  fileFilter(req, file, cb) {
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.mimetype)) return cb(ApiError.badRequest('Only JPG, PNG or WEBP images'));
    return cb(null, true);
  },
}).single('image');

// Short ad creative (MP4 / WEBM, max 50 MB) - stored under /uploads/ads
export const adVideoUpload = multer({
  storage: multer.diskStorage({
    destination: UPLOAD_TMP,
    filename: (req, file, cb) => cb(null, `ad-${crypto.randomBytes(10).toString('hex')}${path.extname(file.originalname).toLowerCase().slice(0, 6)}`),
  }),
  limits: { fileSize: 50 * 1024 * 1024, files: 1 },
  fileFilter(req, file, cb) {
    if (!['.mp4', '.webm'].includes(path.extname(file.originalname).toLowerCase())) return cb(ApiError.badRequest('Ad videos must be MP4 or WEBM'));
    return cb(null, true);
  },
}).single('video');

// Single subtitle file added to an existing video (max 1 MB)
export const subtitleUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 1024 * 1024, files: 1 },
  fileFilter(req, file, cb) {
    if (path.extname(file.originalname).toLowerCase() !== '.vtt') return cb(ApiError.badRequest('Subtitles must be .vtt (WebVTT) files'));
    return cb(null, true);
  },
}).single('subtitle');
