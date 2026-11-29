import mongoose from 'mongoose';
import { z } from 'zod';
import { TITLE_MODELS } from '../../models/content.js';
import { Notification } from '../../models/engagement.js';
import { ApiError } from '../../utils/ApiError.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { clearCache } from '../../utils/cache.js';
import { notifyTitlePublished } from '../../services/notify.service.js';

const TYPE_LABEL = { movie: 'Movie', tv: 'TV Serial', 'web-series': 'Web Series' };

// GET /api/admin/approvals  - titles waiting for a publisher
export const listPending = asyncHandler(async (req, res) => {
  const items = [];
  for (const [type, Model] of Object.entries(TITLE_MODELS)) {
    const docs = await Model.find({ status: 'pending' }).sort({ 'review.submittedAt': 1 })
      .populate('review.submittedBy', 'name email').populate('genres', 'name').lean();
    docs.forEach((d) => items.push({
      _id: d._id.toString(), id: d.slug, type, typeLabel: TYPE_LABEL[type], title: d.title, year: d.year, ageRating: d.ageRating,
      license: d.license, genres: d.genres.map((g) => g.name), description: d.description, image: d.image,
      submittedBy: d.review?.submittedBy ? { name: d.review.submittedBy.name, email: d.review.submittedBy.email } : null,
      submittedAt: d.review?.submittedAt,
    }));
  }
  items.sort((a, b) => new Date(a.submittedAt ?? 0) - new Date(b.submittedAt ?? 0));
  res.set('Cache-Control', 'private, no-store');
  res.json({ success: true, data: { items } });
});

async function pendingTitle(req) {
  const Model = TITLE_MODELS[req.params.type];
  if (!Model || !mongoose.isValidObjectId(req.params.id)) throw ApiError.notFound('Title not found');
  const doc = await Model.findById(req.params.id);
  if (!doc) throw ApiError.notFound('Title not found');
  if (doc.status !== 'pending') throw ApiError.conflict('This title is not waiting for approval');
  return doc;
}

const noteSchema = z.object({ note: z.string().trim().max(500).optional() });

function notifySubmitter(doc, approved, note, req) {
  const to = doc.review?.submittedBy;
  if (!to || to.equals(req.user._id)) return null;
  return Notification.create({
    audience: 'user', user: to, type: 'account', createdBy: req.user._id,
    title: approved ? `"${doc.title}" is now published` : `"${doc.title}" was sent back to draft`,
    message: approved ? 'Your content was approved and is now live.' : `It was not approved.${note ? ` Note: ${note}` : ''}`,
    link: approved ? `/title/${doc.slug}` : '',
  });
}

export const approve = asyncHandler(async (req, res) => {
  const doc = await pendingTitle(req);
  const { note } = noteSchema.parse(req.body ?? {});
  doc.status = 'published';
  doc.review = { ...doc.review?.toObject?.() ?? doc.review, decidedBy: req.user._id, decidedAt: new Date(), note: note ?? '' };
  await doc.save();
  await notifySubmitter(doc, true, note, req);
  await notifyTitlePublished(doc, req.params.type);
  clearCache();
  res.json({ success: true, data: { id: doc.slug, status: doc.status } });
});

export const reject = asyncHandler(async (req, res) => {
  const doc = await pendingTitle(req);
  const { note } = noteSchema.parse(req.body ?? {});
  doc.status = 'draft';
  doc.review = { ...doc.review?.toObject?.() ?? doc.review, decidedBy: req.user._id, decidedAt: new Date(), note: note ?? '' };
  await doc.save();
  await notifySubmitter(doc, false, note, req);
  clearCache();
  res.json({ success: true, data: { id: doc.slug, status: doc.status } });
});
