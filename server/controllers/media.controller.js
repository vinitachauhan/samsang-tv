import path from 'node:path';
import { Video } from '../models/Video.js';
import { Episode, Movie } from '../models/content.js';
import { storageFor, contentTypeOf } from '../services/storage.service.js';
import { createMediaToken, verifyMediaToken } from '../utils/mediaToken.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const ALLOWED_EXT = new Set(['.m3u8', '.ts', '.m4s', '.vtt', '.jpg', '.mp4']);

// GET /api/playback/:key  → short-lived signed URLs for the player
export const getPlayback = asyncHandler(async (req, res) => {
  const video = await Video.findOne({ key: String(req.params.key).toLowerCase() });
  if (!video) throw ApiError.notFound('Video not found');
  // Parental control: the strictest rating of any title / episode using this video
  const users = await Promise.all([Movie.find({ videoKey: video.key }).select('minAge').lean(), Episode.find({ videoKey: video.key }).select('minAge').lean()]);
  const minAge = Math.max(0, ...users.flat().map((d) => d.minAge));
  if (minAge > req.maxAge) return res.status(403).json({ success: false, code: 'RESTRICTED', message: 'This content is not available for this profile' });
  if (video.status !== 'ready') {
    return res.status(409).json({ success: false, message: 'The video is still processing', data: { status: video.status, progress: video.progress } });
  }
  const { token, expiresAt } = createMediaToken(video.key);
  const base = `/media/${token}`;
  res.set('Cache-Control', 'private, no-store');
  return res.json({
    success: true,
    data: {
      ...video.toPublic(),
      hlsUrl: `${base}/master.m3u8`,
      posterUrl: video.hasPoster ? `${base}/poster.jpg` : null,
      downloadUrl: video.downloadable ? `${base}/download.mp4` : null,
      expiresAt,
    },
  });
});

// GET /media/:token/*  → serves HLS files only when the token is valid for that video
export const serveMedia = asyncHandler(async (req, res) => {
  const claim = verifyMediaToken(req.params.token);
  if (!claim) throw ApiError.forbidden('The video link has expired. Please refresh the page.');

  const rel = path.posix.normalize(String(req.params[0] || ''));
  if (!rel || rel.startsWith('..') || rel.includes('\0') || !ALLOWED_EXT.has(path.posix.extname(rel))) {
    throw ApiError.notFound('File not found');
  }

  const video = await Video.findOne({ key: claim.videoKey }).select('prefix storage downloadable status key title').lean();
  if (!video || video.status !== 'ready') throw ApiError.notFound('Video not found');
  if (rel === 'download.mp4' && !video.downloadable) throw ApiError.forbidden('The licence for this video does not allow downloads');

  const key = `${video.prefix}/${rel}`;
  const store = storageFor(video.storage);
  const type = contentTypeOf(rel);
  const ttlLeft = Math.max(0, claim.exp - Math.floor(Date.now() / 1000));
  res.set('Cache-Control', rel.endsWith('.m3u8') ? 'private, max-age=30' : `private, max-age=${Math.min(ttlLeft, 86400)}`);

  if (store.name === 's3') {
    // Playlists are proxied (their relative URLs must keep pointing here);
    // segments redirect to a short-lived presigned URL served straight from S3/R2.
    if (rel.endsWith('.m3u8')) {
      const text = await store.readText(key);
      if (text == null) throw ApiError.notFound('File not found');
      return res.type(type).send(text);
    }
    return res.redirect(302, await store.signedUrl(key, 300));
  }

  const file = await store.open(key);
  if (!file) throw ApiError.notFound('File not found');
  res.set('Content-Type', type);
  res.set('Accept-Ranges', 'bytes');
  if (rel === 'download.mp4') {
    res.set('Content-Disposition', `attachment; filename="${video.key}.mp4"`);
  }

  // Byte-range support (seeking in MP4 downloads, Safari)
  const range = req.headers.range?.match(/^bytes=(\d*)-(\d*)$/);
  if (range) {
    const start = range[1] ? Number(range[1]) : 0;
    const end = range[2] ? Math.min(Number(range[2]), file.size - 1) : file.size - 1;
    if (start > end || start >= file.size) {
      res.set('Content-Range', `bytes */${file.size}`);
      return res.status(416).end();
    }
    res.status(206).set({ 'Content-Range': `bytes ${start}-${end}/${file.size}`, 'Content-Length': end - start + 1 });
    return file.createStream({ start, end }).pipe(res);
  }
  res.set('Content-Length', file.size);
  return file.createStream().pipe(res);
});
