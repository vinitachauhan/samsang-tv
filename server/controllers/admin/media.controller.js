import fsp from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { z } from 'zod';
import { Video } from '../../models/Video.js';
import { Episode, Movie } from '../../models/content.js';
import { storageFor, LOCAL_MEDIA_ROOT } from '../../services/storage.service.js';
import { firstPts, makeWebpVariants, patchMasterSubtitles, probe, subtitleFiles } from '../../services/ffmpeg.service.js';
import { enqueueVideo } from '../../services/videoQueue.js';
import { sniffImageType } from '../../middleware/upload.js';
import { UPLOAD_ROOT, persistUpload } from '../../services/uploads.service.js';
import { ApiError } from '../../utils/ApiError.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { clearCache } from '../../utils/cache.js';
import { getSettings } from '../../services/settings.service.js';

const keySchema = z.string().trim().toLowerCase().regex(/^[a-z0-9][a-z0-9-]{1,80}$/, 'Video key: a-z, 0-9 and - (2-81 characters)');
const langSchema = z.string().trim().toLowerCase().regex(/^[a-z]{2,3}(-[a-z0-9]{2,8})?$/, 'Use a language code such as hi, en or ta');
const labelSchema = z.string().trim().min(1).max(40);

const uploadBody = z.object({
  key: keySchema,
  title: z.string().trim().min(1).max(200),
  license: z.string().trim().max(200).default(''),
  downloadable: z.enum(['true', 'false']).default('false').transform((v) => v === 'true'),
  replace: z.enum(['true', 'false']).default('false').transform((v) => v === 'true'),
  subtitleLangs: z.string().default('[]'),
  subtitleLabels: z.string().default('[]'),
  audioNames: z.string().default('{}'), // {"hin":"Hindi"}
});

const removeFiles = (files) => Promise.all(Object.values(files ?? {}).flat().map((f) => fsp.rm(f.path, { force: true })));

// GET /api/admin/videos  (processing status list)
export const listVideos = asyncHandler(async (req, res) => {
  const q = ['queued', 'processing', 'ready', 'failed'].includes(req.query.status) ? { status: req.query.status } : {};
  const [videos, movieRefs, episodeRefs] = await Promise.all([
    Video.find(q).sort({ updatedAt: -1 }).limit(200).lean(),
    Movie.find({ videoKey: { $ne: null } }).select('videoKey slug title').lean(),
    Episode.find({ videoKey: { $ne: null } }).select('videoKey seasonNumber number title').lean(),
  ]);
  const usedBy = new Map();
  movieRefs.forEach((m) => usedBy.set(m.videoKey, [...(usedBy.get(m.videoKey) ?? []), m.title]));
  episodeRefs.forEach((e) => usedBy.set(e.videoKey, [...(usedBy.get(e.videoKey) ?? []), `S${e.seasonNumber} E${e.number} ${e.title}`]));
  res.json({
    success: true,
    data: { items: videos.map((v) => ({ ...Video.hydrate(v).toPublic(), createdAt: v.createdAt, usedBy: usedBy.get(v.key) ?? [] })) },
  });
});

// POST /api/admin/videos  multipart: video, subtitles[] + fields (see uploadBody)
export const uploadVideo = asyncHandler(async (req, res) => {
  const video = req.files?.video?.[0];
  try {
    if (!video) throw ApiError.badRequest('Choose a video file');
    const maxMb = getSettings().security?.maxUploadMb ?? 4096;
    if (video.size > maxMb * 1024 * 1024) throw ApiError.badRequest(`The video is larger than ${maxMb} MB (the limit can be changed in Super Admin → API Settings)`);
    const body = uploadBody.parse(req.body);
    const langs = JSON.parse(body.subtitleLangs);
    const labels = JSON.parse(body.subtitleLabels);
    const subFiles = req.files?.subtitles ?? [];
    if (!Array.isArray(langs) || langs.length !== subFiles.length || labels.length !== subFiles.length) {
      throw ApiError.badRequest('Every subtitle file needs a language and a label');
    }
    const subtitles = subFiles.map((f, i) => ({ lang: langSchema.parse(langs[i]), label: labelSchema.parse(labels[i]), file: f.path }));
    if (new Set(subtitles.map((s) => s.lang)).size !== subtitles.length) throw ApiError.badRequest('Only one subtitle per language');
    for (const s of subtitles) {
      const head = (await fsp.readFile(s.file, 'utf8')).replace(/^﻿/, '').slice(0, 6);
      if (head !== 'WEBVTT') throw ApiError.badRequest(`${s.label}: the file is not in WebVTT format`);
    }
    let audioNames = {};
    try { audioNames = JSON.parse(body.audioNames); } catch { /* optional */ }

    const existing = await Video.findOne({ key: body.key }).lean();
    if (existing && ['queued', 'processing'].includes(existing.status)) throw ApiError.conflict('A video with this key is still processing');
    if (existing?.status === 'ready' && !body.replace) throw ApiError.conflict('A video with this key already exists. Choose "Replace" or use a new key.');

    // Real format check: FFmpeg must be able to read a video stream
    const info = await probe(video.path).catch(() => null);
    if (!info) throw ApiError.badRequest('This file is not a valid video (FFmpeg could not read it)');

    const position = await enqueueVideo(video.path, {
      key: body.key, title: body.title, license: body.license, downloadable: body.downloadable,
      subtitles, audioNames, createdBy: req.user._id,
    });
    return res.status(202).json({
      success: true,
      message: position > 1 ? `Queued at position #${position}` : 'Processing has started',
      data: { key: body.key, durationSec: Math.round(info.durationSec), sourceHeight: info.height, audioTracks: info.audioLangs.length, position },
    });
  } catch (err) {
    await removeFiles(req.files);
    throw err;
  }
});

async function videoOr404(key) {
  const v = await Video.findOne({ key: String(key).toLowerCase() });
  if (!v) throw ApiError.notFound('Video not found');
  return v;
}

// DELETE /api/admin/videos/:key  (removes files and unlinks titles / episodes)
export const deleteVideo = asyncHandler(async (req, res) => {
  const v = await videoOr404(req.params.key);
  if (['queued', 'processing'].includes(v.status)) throw ApiError.conflict('A video cannot be deleted while it is processing');
  await storageFor(v.storage).remove(v.prefix);
  const [m, e] = await Promise.all([
    Movie.updateMany({ videoKey: v.key }, { videoKey: null }),
    Episode.updateMany({ videoKey: v.key }, { videoKey: null }),
  ]);
  await v.deleteOne();
  clearCache();
  res.json({ success: true, data: { deleted: v.key, unlinked: m.modifiedCount + e.modifiedCount } });
});

// POST /api/admin/videos/:key/subtitles  multipart: subtitle (.vtt) + lang + label
export const addSubtitle = asyncHandler(async (req, res) => {
  const v = await videoOr404(req.params.key);
  if (v.status !== 'ready') throw ApiError.conflict('Add subtitles once the video is ready');
  if (!req.file) throw ApiError.badRequest('Choose a subtitle (.vtt) file');
  const lang = langSchema.parse(req.body.lang);
  const label = labelSchema.parse(req.body.label);
  const store = storageFor(v.storage);

  let pts = v.ptsOffset;
  if (!pts && v.storage === 'local') {
    const firstDir = `${v.renditions[0]?.height}p`;
    pts = await firstPts(path.join(LOCAL_MEDIA_ROOT, v.prefix, firstDir, 'seg_0000.ts'));
    v.ptsOffset = pts;
  }
  const files = subtitleFiles(req.file.buffer.toString('utf8'), lang, pts || 126000, v.durationSec);
  await store.putBuffer(`${v.prefix}/subs/${lang}.vtt`, Buffer.from(files.vtt));
  await store.putBuffer(`${v.prefix}/subs/${lang}.m3u8`, Buffer.from(files.m3u8));

  const subs = [...v.subtitles.filter((s) => s.lang !== lang), { lang, label }];
  const master = await store.readText(`${v.prefix}/master.m3u8`);
  if (master == null) throw ApiError.notFound('Master playlist not found');
  await store.putBuffer(`${v.prefix}/master.m3u8`, Buffer.from(patchMasterSubtitles(master, subs)));
  v.subtitles = subs;
  await v.save();
  res.json({ success: true, data: { subtitles: v.subtitles } });
});

// DELETE /api/admin/videos/:key/subtitles/:lang
export const removeSubtitle = asyncHandler(async (req, res) => {
  const v = await videoOr404(req.params.key);
  const lang = String(req.params.lang).toLowerCase();
  if (!v.subtitles.some((s) => s.lang === lang)) throw ApiError.notFound('Subtitle not found');
  const store = storageFor(v.storage);
  const subs = v.subtitles.filter((s) => s.lang !== lang);
  const master = await store.readText(`${v.prefix}/master.m3u8`);
  await store.putBuffer(`${v.prefix}/master.m3u8`, Buffer.from(patchMasterSubtitles(master, subs)));
  v.subtitles = subs;
  await v.save();
  res.json({ success: true, data: { subtitles: v.subtitles } });
});

// POST /api/admin/uploads/ad-video  multipart: video (MP4/WEBM ≤ 50 MB, ≤ 120 s)
export const uploadAdVideo = asyncHandler(async (req, res) => {
  if (!req.file) throw ApiError.badRequest('Choose an ad video');
  try {
    const info = await probe(req.file.path).catch(() => null);
    if (!info) throw ApiError.badRequest('This file is not a valid video');
    if (info.durationSec > 121) throw ApiError.badRequest('Ads must be shorter than 2 minutes');
    const dir = path.join(UPLOAD_ROOT, 'ads');
    await fsp.mkdir(dir, { recursive: true });
    const name = `${Date.now().toString(36)}-${crypto.randomBytes(6).toString('hex')}${path.extname(req.file.originalname).toLowerCase()}`;
    await fsp.copyFile(req.file.path, path.join(dir, name));
    await persistUpload(path.join('ads', name));
    res.status(201).json({ success: true, data: { url: `/uploads/ads/${name}`, durationSec: Math.round(info.durationSec) } });
  } finally {
    await fsp.rm(req.file.path, { force: true });
  }
});

// POST /api/admin/uploads/image  multipart: image, kind=poster|banner|thumbnail
export const uploadImage = asyncHandler(async (req, res) => {
  if (!req.file) throw ApiError.badRequest('Choose an image');
  const ext = sniffImageType(req.file.buffer);
  if (!ext) throw ApiError.badRequest('This file is not a valid JPG, PNG or WEBP image');
  const kind = ['poster', 'banner', 'thumbnail'].includes(req.body.kind) ? req.body.kind : 'poster';
  const dir = path.join(UPLOAD_ROOT, 'content', kind);
  await fsp.mkdir(dir, { recursive: true });
  const base = `${Date.now().toString(36)}-${crypto.randomBytes(6).toString('hex')}`;
  const name = `${base}.${ext}`;
  const original = path.join(dir, name);
  await fsp.writeFile(original, req.file.buffer);
  // Responsive WebP copies (never upscaled): <name>-480.webp, -960.webp, -1600.webp.
  // The client builds a srcset from these, so phones download a fraction of the original.
  const variants = await makeWebpVariants(original, path.join(dir, base), [480, 960, 1600]).catch(() => []);
  await Promise.all([name, ...variants.map((w) => `${base}-${w}.webp`)].map((f) => persistUpload(path.join('content', kind, f))));
  res.status(201).json({ success: true, data: { url: `/uploads/content/${kind}/${name}`, variants: variants.map((w) => `/uploads/content/${kind}/${base}-${w}.webp`) } });
});
