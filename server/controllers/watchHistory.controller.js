import mongoose from 'mongoose';
import { z } from 'zod';
import { Profile } from '../models/Profile.js';
import { WatchHistory } from '../models/WatchHistory.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const progressSchema = z.object({
  profileId: z.string().refine(mongoose.isValidObjectId, 'Invalid profile'),
  contentId: z.string().trim().min(1).max(100).regex(/^[a-z0-9-]+$/),
  season: z.coerce.number().int().min(0).max(100).default(0),
  episode: z.coerce.number().int().min(0).max(1000).default(0),
  position: z.coerce.number().min(0).max(24 * 3600),
  duration: z.coerce.number().positive().max(24 * 3600),
});

const COMPLETE_AT = 0.95;

async function ownProfile(req, profileId) {
  if (!mongoose.isValidObjectId(profileId)) throw ApiError.badRequest('profileId required');
  const profile = await Profile.exists({ _id: profileId, user: req.user._id });
  if (!profile) throw ApiError.notFound('Profile not found');
  return profileId;
}

// GET /api/watch-history?profileId=...&limit=50
export const listHistory = asyncHandler(async (req, res) => {
  const profile = await ownProfile(req, req.query.profileId);
  const limit = Math.min(Number(req.query.limit) || 100, 500);
  const items = await WatchHistory.find({ profile }).sort({ lastWatchedAt: -1 }).limit(limit);
  res.json({ success: true, data: { items: items.map((i) => i.toPublic()) } });
});

// POST /api/watch-history  (upsert the position for one movie / episode)
export const saveProgress = asyncHandler(async (req, res) => {
  const b = req.body;
  const profile = await ownProfile(req, b.profileId);
  const position = Math.min(b.position, b.duration);
  const item = await WatchHistory.findOneAndUpdate(
    { profile, contentId: b.contentId, season: b.season, episode: b.episode },
    {
      $set: { user: req.user._id, position, duration: b.duration, completed: position / b.duration >= COMPLETE_AT, lastWatchedAt: new Date() },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  );
  res.json({ success: true, data: { item: item.toPublic() } });
});

// DELETE /api/watch-history/:id   or   DELETE /api/watch-history?profileId=... (clear all)
export const deleteHistory = asyncHandler(async (req, res) => {
  if (req.params.id) {
    if (!mongoose.isValidObjectId(req.params.id)) throw ApiError.notFound('Entry not found');
    const r = await WatchHistory.deleteOne({ _id: req.params.id, user: req.user._id });
    if (!r.deletedCount) throw ApiError.notFound('Entry not found');
    return res.json({ success: true, message: 'Removed from history' });
  }
  const profile = await ownProfile(req, req.query.profileId);
  const filter = { profile };
  if (req.query.contentId) filter.contentId = String(req.query.contentId).slice(0, 100); // one title, every episode
  const r = await WatchHistory.deleteMany(filter);
  return res.json({ success: true, message: `${r.deletedCount} entries removed` });
});
