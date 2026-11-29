import { z } from 'zod';
import rateLimit from 'express-rate-limit';
import { REPORT_REASONS, Report, Review } from '../models/engagement.js';
import { findTitleDoc } from '../services/catalog.service.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const reviewSchema = z.object({
  rating: z.coerce.number().int().min(1).max(5),
  text: z.string().trim().max(1000).optional(),
});
export const reportSchema = z.object({
  contentId: z.string().trim().toLowerCase().regex(/^[a-z0-9-]{1,100}$/),
  episode: z.string().trim().max(20).optional(),
  reason: z.enum(REPORT_REASONS),
  details: z.string().trim().max(1000).optional(),
});

// Max 10 reports per IP per hour (prevents spam)
export const reportLimiter = rateLimit({ windowMs: 60 * 60 * 1000, limit: 10, standardHeaders: 'draft-7', legacyHeaders: false, message: { success: false, message: 'Too many reports. Please try again later.' } });

async function titleOr404(slug) {
  const found = await findTitleDoc(String(slug).toLowerCase());
  if (!found) throw ApiError.notFound('Title not found');
  return found;
}

// GET /api/titles/:slug/reviews?page=
export const listReviews = asyncHandler(async (req, res) => {
  const slug = String(req.params.slug).toLowerCase();
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = 10;
  const q = { contentId: slug, status: 'visible' };
  const [items, total, agg, mine] = await Promise.all([
    Review.find(q).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).populate('user', 'name avatar').lean(),
    Review.countDocuments(q),
    Review.aggregate([{ $match: q }, { $group: { _id: null, avg: { $avg: '$rating' } } }]),
    req.user ? Review.findOne({ contentId: slug, user: req.user._id }).lean() : null,
  ]);
  res.json({
    success: true,
    data: {
      items: items.map((r) => ({ id: r._id.toString(), rating: r.rating, text: r.text, createdAt: r.createdAt, user: { name: r.user?.name ?? 'User', avatar: r.user?.avatar || null } })),
      total,
      page,
      pages: Math.max(1, Math.ceil(total / limit)),
      average: agg[0] ? Math.round(agg[0].avg * 10) / 10 : null,
      mine: mine && { rating: mine.rating, text: mine.text, status: mine.status },
    },
  });
});

// PUT /api/titles/:slug/reviews  (create or update my review)
export const upsertReview = asyncHandler(async (req, res) => {
  const { doc, type } = await titleOr404(req.params.slug);
  const review = await Review.findOneAndUpdate(
    { user: req.user._id, contentId: doc.slug },
    { $set: { rating: req.body.rating, text: req.body.text ?? '', contentType: type, contentTitle: doc.title } },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  );
  res.json({ success: true, data: { review: { rating: review.rating, text: review.text, status: review.status } } });
});

export const deleteMyReview = asyncHandler(async (req, res) => {
  const r = await Review.deleteOne({ user: req.user._id, contentId: String(req.params.slug).toLowerCase() });
  if (!r.deletedCount) throw ApiError.notFound('Review not found');
  res.json({ success: true });
});

// POST /api/reports  (guests allowed)
export const createReport = asyncHandler(async (req, res) => {
  const { doc } = await titleOr404(req.body.contentId);
  await Report.create({ ...req.body, contentTitle: doc.title, user: req.user?._id, ip: req.ip });
  res.status(201).json({ success: true, message: 'Report received. Our team will look at it soon. Thank you!' });
});
