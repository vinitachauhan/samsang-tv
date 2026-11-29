import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { pipeline } from 'node:stream/promises';
import { Readable } from 'node:stream';
import { fileURLToPath } from 'node:url';
import mongoose from 'mongoose';
import { z } from 'zod';
import { config } from '../../config/env.js';
import { dbMode, dbStatus } from '../../config/db.js';
import { AuditLog } from '../../models/system.js';
import { User } from '../../models/User.js';
import { Video } from '../../models/Video.js';
import { WatchHistory } from '../../models/WatchHistory.js';
import { TITLE_MODELS } from '../../models/content.js';
import { Report, Review } from '../../models/engagement.js';
import { Session } from '../../models/Session.js';
import { LOCAL_MEDIA_ROOT, dirSize } from '../../services/storage.service.js';
import { getSettings, updateSettings } from '../../services/settings.service.js';
import { queueLength } from '../../services/videoQueue.js';
import { UPLOAD_ROOT } from '../user.controller.js';
import { ApiError } from '../../utils/ApiError.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { logEvent } from '../../services/audit.service.js';
import { isHttpsUrl, isSafeAppPath } from '../../utils/safeLink.js';

const BACKUP_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../backups');
const UPLOAD_TMP = path.join(os.tmpdir(), 'stv-uploads');
const startedAt = Date.now();

// ---------------------------------------------------------------- Settings
const url = z.string().trim().max(300).refine((v) => v === '' || isSafeAppPath(v) || isHttpsUrl(v), 'The link must be a /path or an https:// URL');
export const settingsSchema = z.object({
  site: z.object({
    maintenanceMode: z.boolean(),
    maintenanceMessage: z.string().trim().max(300),
    allowSignups: z.boolean(),
    announcement: z.string().trim().max(200),
    announcementLink: url,
    supportEmail: z.union([z.literal(''), z.string().trim().email()]),
    defaultLanguage: z.string().trim().max(40),
  }).partial().optional(),
  ads: z.object({
    enabled: z.boolean(), preRoll: z.boolean(), midRoll: z.boolean(), postRoll: z.boolean(), showToGuests: z.boolean(),
    midRollIntervalMin: z.number().int().min(5).max(120), maxAdsPerHour: z.number().int().min(0).max(30),
  }).partial().optional(),
  security: z.object({
    apiRateLimit: z.number().int().min(100).max(100000),
    authRateLimit: z.number().int().min(5).max(1000),
    maxUploadMb: z.number().int().min(50).max(20480),
  }).partial().optional(),
}).strict();

export const getAllSettings = asyncHandler(async (req, res) => {
  const s = getSettings();
  res.json({
    success: true,
    data: {
      site: s.site, ads: s.ads, security: s.security, updatedAt: s.updatedAt,
      // Read-only environment info (never secrets)
      environment: {
        nodeEnv: config.NODE_ENV, clientUrls: config.clientOrigins, database: dbMode(), storage: config.STORAGE_DRIVER,
        s3Bucket: config.STORAGE_DRIVER === 's3' ? config.S3_BUCKET : null, smtpConfigured: !!config.SMTP_HOST,
        accessTokenTtl: config.ACCESS_TOKEN_TTL, refreshTokenDays: config.REFRESH_TOKEN_DAYS, cookieSameSite: config.COOKIE_SAMESITE,
        mediaUrlTtlSeconds: config.MEDIA_URL_TTL_SECONDS,
      },
    },
  });
});

export const saveSettings = asyncHandler(async (req, res) => {
  const s = await updateSettings(req.body, req.user._id);
  res.json({ success: true, data: { site: s.site, ads: s.ads, security: s.security, updatedAt: s.updatedAt } });
});

// ---------------------------------------------------------------- Security actions
// Logs every user (except the super admin doing it) out of every device.
export const logoutEveryone = asyncHandler(async (req, res) => {
  const r = await User.updateMany({ _id: { $ne: req.user._id } }, { $inc: { tokenVersion: 1 } });
  const s = await Session.updateMany({ user: { $ne: req.user._id }, revokedAt: null }, { revokedAt: new Date() });
  res.json({ success: true, message: `Ended ${s.modifiedCount} sessions for ${r.modifiedCount} users` });
});

// ---------------------------------------------------------------- Activity logs
export const listAudit = asyncHandler(async (req, res) => {
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(200, Number(req.query.limit) || 50);
  const q = {};
  if (req.query.action) q.action = new RegExp(`^${String(req.query.action).replace(/[^\w.-]/g, '')}`);
  if (req.query.actor) q.actorEmail = new RegExp(String(req.query.actor).replace(/[.*+?^${}()|[\]\\]/g, '\\$&').slice(0, 60), 'i');
  if (req.query.from || req.query.to) {
    q.createdAt = {};
    if (req.query.from) q.createdAt.$gte = new Date(req.query.from);
    if (req.query.to) q.createdAt.$lte = new Date(`${req.query.to}T23:59:59.999Z`);
  }
  const [items, total] = await Promise.all([
    AuditLog.find(q).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
    AuditLog.countDocuments(q),
  ]);
  res.json({ success: true, data: { items, total, page, pages: Math.max(1, Math.ceil(total / limit)) } });
});

// ---------------------------------------------------------------- System health
export const health = asyncHandler(async (req, res) => {
  const t0 = Date.now();
  let dbPingMs = null;
  let dbStats = null;
  let collections = [];
  if (mongoose.connection.readyState === 1) {
    await mongoose.connection.db.admin().ping();
    dbPingMs = Date.now() - t0;
    const st = await mongoose.connection.db.stats();
    dbStats = { dataSize: st.dataSize, storageSize: st.storageSize, indexSize: st.indexSize, objects: st.objects, collections: st.collections };
    const names = (await mongoose.connection.db.listCollections().toArray()).map((c) => c.name).sort();
    collections = await Promise.all(names.map(async (n) => ({ name: n, count: await mongoose.connection.db.collection(n).estimatedDocumentCount() })));
  }
  let disk = null;
  try {
    const s = await fsp.statfs(path.resolve('.'));
    disk = { total: s.blocks * s.bsize, free: s.bavail * s.bsize };
  } catch { /* not supported */ }
  const mem = process.memoryUsage();
  res.set('Cache-Control', 'no-store');
  res.json({
    success: true,
    data: {
      status: dbStatus() === 'connected' ? 'healthy' : 'degraded',
      uptimeSec: Math.round((Date.now() - startedAt) / 1000),
      node: process.version, platform: `${os.type()} ${os.release()} (${os.arch()})`, pid: process.pid,
      cpu: { cores: os.cpus().length, loadAvg: os.loadavg() },
      memory: { rss: mem.rss, heapUsed: mem.heapUsed, heapTotal: mem.heapTotal, systemFree: os.freemem(), systemTotal: os.totalmem() },
      database: { status: dbStatus(), mode: dbMode(), pingMs: dbPingMs, stats: dbStats, collections },
      disk,
      videoQueue: queueLength(),
      maintenanceMode: getSettings().site.maintenanceMode,
    },
  });
});

// ---------------------------------------------------------------- Storage
async function storageReport() {
  const videos = await Video.find().select('key title status sizeBytes storage prefix updatedAt').sort({ sizeBytes: -1 }).lean();
  const known = new Set(videos.map((v) => v.key));
  let orphanFolders = [];
  try {
    const dirs = await fsp.readdir(path.join(LOCAL_MEDIA_ROOT, 'videos'), { withFileTypes: true });
    orphanFolders = await Promise.all(dirs.filter((d) => d.isDirectory() && !known.has(d.name))
      .map(async (d) => ({ key: d.name, bytes: await dirSize(path.join(LOCAL_MEDIA_ROOT, 'videos', d.name)) })));
  } catch { /* no local media yet */ }
  const uploadFolders = {};
  for (const sub of ['avatars', 'content/poster', 'content/banner', 'content/thumbnail']) uploadFolders[sub] = await dirSize(path.join(UPLOAD_ROOT, sub));
  return {
    driver: config.STORAGE_DRIVER,
    videos: videos.map((v) => ({ key: v.key, title: v.title, status: v.status, bytes: v.sizeBytes ?? 0, storage: v.storage, updatedAt: v.updatedAt })),
    totals: { videos: videos.reduce((n, v) => n + (v.sizeBytes ?? 0), 0), uploads: Object.values(uploadFolders).reduce((a, b) => a + b, 0), tempUploads: await dirSize(UPLOAD_TMP), backups: await dirSize(BACKUP_DIR) },
    uploadFolders,
    orphanFolders,
  };
}

export const storage = asyncHandler(async (req, res) => {
  res.json({ success: true, data: await storageReport() });
});

// POST /api/super/storage/cleanup - removes local video folders with no Video record + stale temp uploads (>24h)
export const cleanupStorage = asyncHandler(async (req, res) => {
  const report = await storageReport();
  let freed = 0;
  for (const o of report.orphanFolders) {
    await fsp.rm(path.join(LOCAL_MEDIA_ROOT, 'videos', o.key), { recursive: true, force: true });
    freed += o.bytes;
  }
  let tempRemoved = 0;
  if (queueLength() === 0) {
    try {
      for (const f of await fsp.readdir(UPLOAD_TMP)) {
        const p = path.join(UPLOAD_TMP, f);
        const st = await fsp.stat(p);
        if (Date.now() - st.mtimeMs > 24 * 3600 * 1000) {
          freed += st.size;
          tempRemoved += 1;
          await fsp.rm(p, { force: true });
        }
      }
    } catch { /* no temp dir */ }
  }
  res.json({ success: true, message: `Removed ${report.orphanFolders.length} orphan folders and ${tempRemoved} old temp files`, data: { freedBytes: freed } });
});

// ---------------------------------------------------------------- Backups (gzip'd Extended JSON)
const EJSON = mongoose.mongo.BSON.EJSON;
const BACKUP_NAME = /^backup-\d{8}-\d{6}\.json\.gz$/;
const SKIP_COLLECTIONS = new Set(['sessions']); // never export login sessions

export const listBackups = asyncHandler(async (req, res) => {
  await fsp.mkdir(BACKUP_DIR, { recursive: true });
  const files = (await fsp.readdir(BACKUP_DIR)).filter((f) => BACKUP_NAME.test(f));
  const items = await Promise.all(files.map(async (name) => {
    const st = await fsp.stat(path.join(BACKUP_DIR, name));
    return { name, bytes: st.size, createdAt: st.mtime };
  }));
  items.sort((a, b) => b.createdAt - a.createdAt);
  res.json({ success: true, data: { items } });
});

export const createBackup = asyncHandler(async (req, res) => {
  await fsp.mkdir(BACKUP_DIR, { recursive: true });
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace('T', '-').slice(0, 15);
  const name = `backup-${stamp}.json.gz`;
  const file = path.join(BACKUP_DIR, name);
  const db = mongoose.connection.db;
  const names = (await db.listCollections().toArray()).map((c) => c.name).filter((n) => !SKIP_COLLECTIONS.has(n)).sort();
  const counts = {};

  async function* generate() {
    yield `{"meta":${JSON.stringify({ app: 'samsang-tv', createdAt: new Date(), database: db.databaseName, by: req.user.email })},"collections":{`;
    for (const [i, n] of names.entries()) {
      yield `${i ? ',' : ''}${JSON.stringify(n)}:[`;
      let first = true;
      counts[n] = 0;
      for await (const doc of db.collection(n).find()) {
        yield `${first ? '' : ','}${EJSON.stringify(doc, { relaxed: false })}`;
        first = false;
        counts[n] += 1;
      }
      yield ']';
    }
    yield '}}';
  }
  await pipeline(Readable.from(generate()), zlib.createGzip(), fs.createWriteStream(file));
  const st = await fsp.stat(file);
  res.status(201).json({ success: true, data: { name, bytes: st.size, collections: counts } });
});

function backupPath(name) {
  if (!BACKUP_NAME.test(name)) throw ApiError.badRequest('Invalid backup name');
  return path.join(BACKUP_DIR, name);
}

export const downloadBackup = asyncHandler(async (req, res) => {
  const file = backupPath(req.params.name);
  if (!fs.existsSync(file)) throw ApiError.notFound('Backup not found');
  logEvent(req, 'super.backups.download', { resource: 'backups', resourceId: req.params.name });
  res.set('Cache-Control', 'no-store');
  res.download(file, req.params.name);
});

export const deleteBackup = asyncHandler(async (req, res) => {
  const file = backupPath(req.params.name);
  if (!fs.existsSync(file)) throw ApiError.notFound('Backup not found');
  await fsp.rm(file);
  res.json({ success: true });
});

// ---------------------------------------------------------------- Analytics & reports
export const analytics = asyncHandler(async (req, res) => {
  const days = Math.min(365, Math.max(7, Number(req.query.days) || 30));
  const since = new Date(Date.now() - days * 86400000);
  const topViews = [];
  for (const [type, M] of Object.entries(TITLE_MODELS)) {
    (await M.find().sort({ views: -1 }).limit(10).select('slug title views status').lean()).forEach((t) => topViews.push({ ...t, type }));
  }
  topViews.sort((a, b) => b.views - a.views);

  const [plays, completion, ratings, reportsByReason, signups, roles, profilesByType] = await Promise.all([
    WatchHistory.aggregate([
      { $match: { lastWatchedAt: { $gte: since } } },
      { $group: { _id: '$contentId', plays: { $sum: 1 }, viewers: { $addToSet: '$user' }, completed: { $sum: { $cond: ['$completed', 1, 0] } } } },
      { $project: { plays: 1, completed: 1, viewers: { $size: '$viewers' } } },
      { $sort: { plays: -1 } }, { $limit: 15 },
    ]),
    WatchHistory.aggregate([{ $match: { lastWatchedAt: { $gte: since } } }, { $group: { _id: null, total: { $sum: 1 }, completed: { $sum: { $cond: ['$completed', 1, 0] } } } }]),
    Review.aggregate([{ $match: { status: 'visible' } }, { $group: { _id: '$contentId', title: { $first: '$contentTitle' }, avg: { $avg: '$rating' }, n: { $sum: 1 } } }, { $sort: { n: -1, avg: -1 } }, { $limit: 10 }]),
    Report.aggregate([{ $group: { _id: '$reason', n: { $sum: 1 }, open: { $sum: { $cond: [{ $eq: ['$status', 'open'] }, 1, 0] } } } }, { $sort: { n: -1 } }]),
    User.aggregate([{ $match: { createdAt: { $gte: since } } }, { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } }, n: { $sum: 1 } } }, { $sort: { _id: 1 } }]),
    User.aggregate([{ $group: { _id: '$role', n: { $sum: 1 } } }]),
    mongoose.model('Profile').aggregate([{ $group: { _id: '$type', n: { $sum: 1 } } }]),
  ]);
  res.json({
    success: true,
    data: {
      days,
      topViews: topViews.slice(0, 10),
      topPlays: plays.map((p) => ({ contentId: p._id, plays: p.plays, viewers: p.viewers, completed: p.completed })),
      completionRate: completion[0] ? Math.round((completion[0].completed / completion[0].total) * 100) : null,
      ratings: ratings.map((r) => ({ contentId: r._id, title: r.title, average: Math.round(r.avg * 10) / 10, reviews: r.n })),
      reportsByReason: reportsByReason.map((r) => ({ reason: r._id, total: r.n, open: r.open })),
      signupsByDay: signups.map((s) => ({ day: s._id, signups: s.n })),
      usersByRole: Object.fromEntries(roles.map((r) => [r._id, r.n])),
      profilesByType: Object.fromEntries(profilesByType.map((p) => [p._id, p.n])),
    },
  });
});

const csvCell = (v) => {
  const s = v == null ? '' : v instanceof Date ? v.toISOString() : String(v);
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s; // prevent CSV formula injection in Excel
  return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

// GET /api/super/analytics/export?type=users|content
export const exportCsv = asyncHandler(async (req, res) => {
  let rows;
  if (req.query.type === 'users') {
    const users = await User.find().sort({ createdAt: 1 }).lean();
    rows = [['name', 'email', 'role', 'status', 'email_verified', 'preferred_language', 'created_at', 'last_login_at'],
      ...users.map((u) => [u.name, u.email, u.role, u.status, u.isEmailVerified, u.preferredLanguage, u.createdAt, u.lastLoginAt])];
  } else if (req.query.type === 'content') {
    rows = [['type', 'slug', 'title', 'year', 'age_rating', 'status', 'views', 'license', 'published_at']];
    for (const [type, M] of Object.entries(TITLE_MODELS)) {
      (await M.find().sort({ title: 1 }).lean()).forEach((t) => rows.push([type, t.slug, t.title, t.year, t.ageRating, t.status, t.views, t.license, t.publishedAt]));
    }
  } else {
    throw ApiError.badRequest('type: users | content');
  }
  logEvent(req, 'super.analytics.export', { resource: 'analytics', resourceId: req.query.type });
  res.set('Content-Type', 'text/csv; charset=utf-8');
  res.set('Content-Disposition', `attachment; filename="samsang-tv-${req.query.type}-${new Date().toISOString().slice(0, 10)}.csv"`);
  res.set('Cache-Control', 'no-store');
  res.send(`﻿${rows.map((r) => r.map(csvCell).join(',')).join('\r\n')}`);
});
