import mongoose from 'mongoose';
import { z } from 'zod';
import { AD_PLACEMENTS, Advertisement, NOTIFICATION_TYPES, Notification, Report, Review } from '../../models/engagement.js';
import { User } from '../../models/User.js';
import { ApiError } from '../../utils/ApiError.js';
import { isHttpsUrl, isSafeAppPath } from '../../utils/safeLink.js';
import { asyncHandler } from '../../utils/asyncHandler.js';

const url = z.string().trim().max(1000).refine((v) => v === '' || isHttpsUrl(v) || (/^\/uploads\//.test(v) && isSafeAppPath(v)), 'Use an https:// URL or an uploaded file');
const clickUrl = z.string().trim().max(1000).refine((v) => v === '' || isHttpsUrl(v), 'The click URL must start with https://');
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const page = (req) => ({ page: Math.max(1, Number(req.query.page) || 1), limit: Math.min(100, Number(req.query.limit) || 20) });
const byId = async (Model, id) => {
  const doc = mongoose.isValidObjectId(id) && (await Model.findById(id));
  if (!doc) throw ApiError.notFound('Record not found');
  return doc;
};

// ---------------------------------------------------------------- Advertisements
export const adSchema = z.object({
  title: z.string().trim().min(1).max(120),
  advertiser: z.string().trim().max(120).optional(),
  type: z.enum(['banner', 'video']),
  placement: z.enum(AD_PLACEMENTS),
  imageUrl: url.optional(),
  videoUrl: url.optional(),
  clickUrl: clickUrl.optional(),
  durationSec: z.coerce.number().min(0).max(120).optional(),
  skipAfterSec: z.coerce.number().min(0).max(60).optional(),
  midrollAtSec: z.coerce.number().min(0).max(36000).optional(),
  priority: z.coerce.number().min(0).max(100).optional(),
  startsAt: z.coerce.date().nullable().optional(),
  endsAt: z.coerce.date().nullable().optional(),
  isActive: z.boolean().optional(),
});
const checkAd = (a) => {
  if (a.type === 'banner' && a.placement !== 'home-banner') throw ApiError.badRequest('Banner ads can only use the home-banner placement');
  if (a.type === 'video' && a.placement === 'home-banner') throw ApiError.badRequest('Video ads are for pre-, mid- or post-roll placements');
  if (a.type === 'banner' && !a.imageUrl) throw ApiError.badRequest('A banner needs an image');
  if (a.type === 'video' && !a.videoUrl) throw ApiError.badRequest('A video ad needs a video URL');
  if (a.startsAt && a.endsAt && a.startsAt > a.endsAt) throw ApiError.badRequest('The end date must be after the start date');
};

export const listAds = asyncHandler(async (req, res) => {
  const items = await Advertisement.find().sort({ isActive: -1, priority: -1, createdAt: -1 }).lean();
  res.json({ success: true, data: { items } });
});
export const createAd = asyncHandler(async (req, res) => {
  checkAd(req.body);
  const ad = await Advertisement.create({ ...req.body, createdBy: req.user._id });
  res.status(201).json({ success: true, data: { item: ad } });
});
export const updateAd = asyncHandler(async (req, res) => {
  const ad = await byId(Advertisement, req.params.id);
  ad.set(req.body);
  checkAd(ad);
  await ad.save();
  res.json({ success: true, data: { item: ad } });
});
export const deleteAd = asyncHandler(async (req, res) => {
  const ad = await byId(Advertisement, req.params.id);
  await ad.deleteOne();
  res.json({ success: true, data: { deleted: ad._id } });
});

// ---------------------------------------------------------------- Notifications
export const notificationSchema = z.object({
  title: z.string().trim().min(1).max(120),
  message: z.string().trim().min(1).max(1000),
  type: z.enum(NOTIFICATION_TYPES).default('announcement'),
  link: z.string().trim().max(300).refine((v) => v === '' || isSafeAppPath(v), 'The link must be an in-app path, e.g. /title/sintel').optional(),
  audience: z.enum(['all', 'user']).default('all'),
  userEmail: z.string().trim().toLowerCase().email().optional(),
});

export const listNotifications = asyncHandler(async (req, res) => {
  const { page: p, limit } = page(req);
  const [items, total] = await Promise.all([
    Notification.find().sort({ createdAt: -1 }).skip((p - 1) * limit).limit(limit).populate('user', 'email').lean(),
    Notification.countDocuments(),
  ]);
  res.json({
    success: true,
    data: { items: items.map(({ readBy, ...n }) => ({ ...n, reads: readBy.length, userEmail: n.user?.email })), total, page: p, pages: Math.max(1, Math.ceil(total / limit)) },
  });
});
export const createNotification = asyncHandler(async (req, res) => {
  const { userEmail, ...body } = req.body;
  if (body.audience === 'user') {
    const user = userEmail && (await User.findOne({ email: userEmail }).select('_id').lean());
    if (!user) throw ApiError.badRequest('No user with this email');
    body.user = user._id;
  }
  const n = await Notification.create({ ...body, createdBy: req.user._id });
  res.status(201).json({ success: true, data: { item: n } });
});
export const deleteNotification = asyncHandler(async (req, res) => {
  const n = await byId(Notification, req.params.id);
  await n.deleteOne();
  res.json({ success: true, data: { deleted: n._id } });
});

// ---------------------------------------------------------------- Reviews moderation
export const listReviews = asyncHandler(async (req, res) => {
  const { page: p, limit } = page(req);
  const q = {};
  if (['visible', 'hidden'].includes(req.query.status)) q.status = req.query.status;
  if (req.query.search) {
    const re = new RegExp(escapeRe(String(req.query.search).slice(0, 60)), 'i');
    q.$or = [{ contentTitle: re }, { text: re }];
  }
  const [items, total] = await Promise.all([
    Review.find(q).sort({ createdAt: -1 }).skip((p - 1) * limit).limit(limit).populate('user', 'name email').lean(),
    Review.countDocuments(q),
  ]);
  res.json({ success: true, data: { items, total, page: p, pages: Math.max(1, Math.ceil(total / limit)) } });
});
export const moderateReview = asyncHandler(async (req, res) => {
  const r = await byId(Review, req.params.id);
  const status = z.enum(['visible', 'hidden']).parse(req.body.status);
  r.status = status;
  r.moderatedBy = req.user._id;
  await r.save();
  res.json({ success: true, data: { item: r } });
});
export const deleteReview = asyncHandler(async (req, res) => {
  const r = await byId(Review, req.params.id);
  await r.deleteOne();
  res.json({ success: true, data: { deleted: r._id } });
});

// ---------------------------------------------------------------- Content reports
export const listReports = asyncHandler(async (req, res) => {
  const { page: p, limit } = page(req);
  const q = ['open', 'resolved', 'dismissed'].includes(req.query.status) ? { status: req.query.status } : {};
  const [items, total, open] = await Promise.all([
    Report.find(q).sort({ status: 1, createdAt: -1 }).skip((p - 1) * limit).limit(limit).populate('user', 'name email').populate('resolvedBy', 'name').select('-ip').lean(),
    Report.countDocuments(q),
    Report.countDocuments({ status: 'open' }),
  ]);
  res.json({ success: true, data: { items, total, open, page: p, pages: Math.max(1, Math.ceil(total / limit)) } });
});
export const updateReport = asyncHandler(async (req, res) => {
  const r = await byId(Report, req.params.id);
  const body = z.object({ status: z.enum(['open', 'resolved', 'dismissed']), resolutionNote: z.string().trim().max(500).optional() }).parse(req.body);
  r.status = body.status;
  if (body.resolutionNote !== undefined) r.resolutionNote = body.resolutionNote;
  if (body.status === 'open') {
    r.resolvedBy = undefined;
    r.resolvedAt = undefined;
  } else {
    r.resolvedBy = req.user._id;
    r.resolvedAt = new Date();
  }
  await r.save();
  res.json({ success: true, data: { item: r } });
});
