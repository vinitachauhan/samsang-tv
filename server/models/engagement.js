import mongoose from 'mongoose';

const { ObjectId } = mongoose.Schema.Types;
const url = { type: String, trim: true, maxlength: 1000, default: '' };

// ---------------------------------------------------------------- Advertisement
// Served from Phase 10. Ads are never shown to Kids profiles (children's advertising rules).
export const AD_PLACEMENTS = ['home-banner', 'pre-roll', 'mid-roll', 'post-roll'];
const adSchema = new mongoose.Schema({
  title: { type: String, required: true, trim: true, maxlength: 120 },
  advertiser: { type: String, trim: true, maxlength: 120, default: '' },
  type: { type: String, enum: ['banner', 'video'], required: true },
  placement: { type: String, enum: AD_PLACEMENTS, required: true, index: true },
  imageUrl: url,
  videoUrl: url,
  clickUrl: url,
  durationSec: { type: Number, min: 0, max: 120, default: 0 },
  skipAfterSec: { type: Number, min: 0, max: 60, default: 5 },
  midrollAtSec: { type: Number, min: 0, default: 600 }, // mid-roll position
  priority: { type: Number, min: 0, max: 100, default: 50 },
  startsAt: Date,
  endsAt: Date,
  isActive: { type: Boolean, default: true, index: true },
  impressions: { type: Number, default: 0 },
  clicks: { type: Number, default: 0 },
  createdBy: { type: ObjectId, ref: 'User' },
}, { timestamps: true });
export const Advertisement = mongoose.model('Advertisement', adSchema);

// ---------------------------------------------------------------- Notification
export const NOTIFICATION_TYPES = ['announcement', 'new-movie', 'new-episode', 'trending', 'account'];
const notificationSchema = new mongoose.Schema({
  title: { type: String, required: true, trim: true, maxlength: 120 },
  message: { type: String, required: true, trim: true, maxlength: 1000 },
  type: { type: String, enum: NOTIFICATION_TYPES, default: 'announcement' },
  link: { type: String, trim: true, maxlength: 300, default: '' }, // in-app path, e.g. /title/sintel
  audience: { type: String, enum: ['all', 'user'], default: 'all', index: true },
  user: { type: ObjectId, ref: 'User', index: true }, // when audience = user
  readBy: [{ type: ObjectId, ref: 'User' }],
  isActive: { type: Boolean, default: true },
  minAge: { type: Number, default: 0 }, // hidden from profiles below this age (Kids)
  ref: { type: String, index: true, sparse: true }, // dedupe key for automatic notifications
  createdBy: { type: ObjectId, ref: 'User' },
}, { timestamps: true });
notificationSchema.index({ createdAt: -1 });
export const Notification = mongoose.model('Notification', notificationSchema);

// ---------------------------------------------------------------- Review (rating + comment)
const reviewSchema = new mongoose.Schema({
  user: { type: ObjectId, ref: 'User', required: true },
  contentId: { type: String, required: true, index: true }, // title slug
  contentType: { type: String, enum: ['movie', 'tv', 'web-series'], required: true },
  contentTitle: { type: String, required: true },
  rating: { type: Number, min: 1, max: 5, required: true },
  text: { type: String, trim: true, maxlength: 1000, default: '' },
  status: { type: String, enum: ['visible', 'hidden'], default: 'visible', index: true },
  moderatedBy: { type: ObjectId, ref: 'User' },
}, { timestamps: true });
reviewSchema.index({ user: 1, contentId: 1 }, { unique: true });
export const Review = mongoose.model('Review', reviewSchema);

// ---------------------------------------------------------------- Content report
export const REPORT_REASONS = ['copyright', 'inappropriate', 'wrong-info', 'playback', 'subtitles', 'other'];
const reportSchema = new mongoose.Schema({
  user: { type: ObjectId, ref: 'User' }, // optional: guests can report too
  contentId: { type: String, required: true, index: true },
  contentTitle: { type: String, required: true },
  episode: { type: String, default: '' }, // e.g. "S1 E3"
  reason: { type: String, enum: REPORT_REASONS, required: true },
  details: { type: String, trim: true, maxlength: 1000, default: '' },
  status: { type: String, enum: ['open', 'resolved', 'dismissed'], default: 'open', index: true },
  resolutionNote: { type: String, trim: true, maxlength: 500, default: '' },
  resolvedBy: { type: ObjectId, ref: 'User' },
  resolvedAt: Date,
  ip: String,
}, { timestamps: true });
export const Report = mongoose.model('Report', reportSchema);
