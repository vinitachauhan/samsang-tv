import mongoose from 'mongoose';
import { z } from 'zod';
import { Profile } from '../models/Profile.js';
import { Reaction, SearchHistory, Watchlist } from '../models/personal.js';
import { Notification } from '../models/engagement.js';
import { findTitleDoc, getTitlesBySlugs } from '../services/catalog.service.js';
import { popularSearches, recordSearch, search, suggest } from '../services/search.service.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const slugSchema = z.string().trim().toLowerCase().regex(/^[a-z0-9-]{1,100}$/, 'Invalid title id');

// Active profile from the X-Profile-Id header (must belong to the logged-in user).
// Falls back to the user's default profile.
async function activeProfile(req) {
  if (req.profile) return req.profile;
  const id = req.get('x-profile-id');
  const profile = id && mongoose.isValidObjectId(id)
    ? await Profile.findOne({ _id: id, user: req.user._id }).lean()
    : await Profile.findOne({ user: req.user._id, isDefault: true }).lean();
  if (!profile) throw ApiError.badRequest('Profile not found');
  req.profile = profile;
  return profile;
}
const maxAgeOf = (p) => (p.type === 'kids' ? p.kidsAgeLimit ?? 7 : p.type === 'family' ? 13 : 18);

// ---------------------------------------------------------------- Watchlist
// GET /api/watchlist → { ids, items } (items respect the profile's parental controls)
export const getWatchlist = asyncHandler(async (req, res) => {
  const profile = await activeProfile(req);
  const rows = await Watchlist.find({ profile: profile._id }).sort({ addedAt: -1 }).limit(500).lean();
  const ids = rows.map((r) => r.contentId);
  const items = req.query.ids === '1' ? [] : await getTitlesBySlugs(ids.slice(0, 100), maxAgeOf(profile));
  res.set('Cache-Control', 'private, no-store');
  res.json({ success: true, data: { ids, items } });
});

// POST /api/watchlist { contentId }  (also accepts { contentIds: [...] } to merge a guest list after login)
export const addToWatchlist = asyncHandler(async (req, res) => {
  const profile = await activeProfile(req);
  const ids = req.body.contentIds ? z.array(slugSchema).max(200).parse(req.body.contentIds) : [slugSchema.parse(req.body.contentId)];
  let added = 0;
  for (const id of ids) {
    if (!(await findTitleDoc(id))) {
      if (ids.length === 1) throw ApiError.notFound('Title not found');
      continue;
    }
    const r = await Watchlist.updateOne({ profile: profile._id, contentId: id }, { $setOnInsert: { user: req.user._id, profile: profile._id, contentId: id, addedAt: new Date() } }, { upsert: true });
    added += r.upsertedCount;
  }
  res.status(201).json({ success: true, data: { added } });
});

// DELETE /api/watchlist/:id
export const removeFromWatchlist = asyncHandler(async (req, res) => {
  const profile = await activeProfile(req);
  const r = await Watchlist.deleteOne({ profile: profile._id, contentId: slugSchema.parse(req.params.id) });
  if (!r.deletedCount) throw ApiError.notFound('Not in your watchlist');
  res.json({ success: true });
});

// ---------------------------------------------------------------- Like / Dislike
// GET /api/titles/:slug/reaction → { likes, dislikes, mine }
export const getReaction = asyncHandler(async (req, res) => {
  const slug = slugSchema.parse(req.params.slug);
  const [counts, mine] = await Promise.all([
    Reaction.aggregate([{ $match: { contentId: slug } }, { $group: { _id: '$value', n: { $sum: 1 } } }]),
    req.user ? activeProfile(req).then((p) => Reaction.findOne({ profile: p._id, contentId: slug }).lean()) : null,
  ]);
  const by = Object.fromEntries(counts.map((c) => [c._id, c.n]));
  res.set('Cache-Control', 'private, no-cache');
  res.json({ success: true, data: { likes: by[1] ?? 0, dislikes: by[-1] ?? 0, mine: mine?.value ?? 0 } });
});

// PUT /api/titles/:slug/reaction { value: 1 | -1 | 0 }  (0 = remove)
export const setReaction = asyncHandler(async (req, res) => {
  const slug = slugSchema.parse(req.params.slug);
  const value = z.union([z.literal(1), z.literal(-1), z.literal(0)]).parse(req.body.value);
  if (!(await findTitleDoc(slug))) throw ApiError.notFound('Title not found');
  const profile = await activeProfile(req);
  if (value === 0) await Reaction.deleteOne({ profile: profile._id, contentId: slug });
  else await Reaction.updateOne({ profile: profile._id, contentId: slug }, { $set: { value, user: req.user._id } }, { upsert: true });
  req.params.slug = slug;
  return getReaction(req, res);
});

// GET /api/reactions/liked → titles this profile liked (newest first)
export const likedTitles = asyncHandler(async (req, res) => {
  const profile = await activeProfile(req);
  const rows = await Reaction.find({ profile: profile._id, value: 1 }).sort({ updatedAt: -1 }).limit(100).lean();
  res.json({ success: true, data: { items: await getTitlesBySlugs(rows.map((r) => r.contentId), maxAgeOf(profile)) } });
});

// ---------------------------------------------------------------- Search
const searchQuery = z.object({
  q: z.string().max(80).default(''),
  type: z.enum(['movie', 'tv', 'web-series']).optional(),
  genre: z.string().max(60).optional(),
  language: z.string().max(60).optional(),
  year: z.string().regex(/^\d{4}(-\d{4})?$/).optional(),
  record: z.enum(['1']).optional(), // only committed searches (Enter / click) count for history + popular
});

// GET /api/search?q=&type=&genre=&language=&year=&record=1
export const doSearch = asyncHandler(async (req, res) => {
  const p = searchQuery.parse(req.query);
  const result = await search(p.q, { ...p, maxAge: req.maxAge });
  if (p.record && p.q.trim().length >= 2) {
    const profileId = req.user ? (await activeProfile(req).catch(() => null))?._id : null;
    recordSearch(p.q, result.total, req.user, profileId).catch(() => {});
  }
  res.set('Cache-Control', 'private, no-cache');
  res.json({ success: true, data: result });
});

// GET /api/search/suggest?q=  (live dropdown, not recorded)
export const doSuggest = asyncHandler(async (req, res) => {
  const q = String(req.query.q ?? '').slice(0, 80);
  res.set('Cache-Control', 'private, no-cache');
  res.json({ success: true, data: await suggest(q, req.maxAge) });
});

// GET /api/search/popular  (hidden for Kids / Family profiles: global terms aren't filtered by age)
export const doPopular = asyncHandler(async (req, res) => {
  res.json({ success: true, data: { items: req.maxAge >= 18 ? await popularSearches() : [] } });
});

export const getHistory = asyncHandler(async (req, res) => {
  const profile = await activeProfile(req);
  const rows = await SearchHistory.find({ profile: profile._id }).sort({ updatedAt: -1 }).limit(20).lean();
  res.set('Cache-Control', 'private, no-store');
  res.json({ success: true, data: { items: rows.map((r) => r.term) } });
});

export const clearHistory = asyncHandler(async (req, res) => {
  const profile = await activeProfile(req);
  const q = { profile: profile._id };
  if (req.query.term) q.term = String(req.query.term).slice(0, 80);
  await SearchHistory.deleteMany(q);
  res.json({ success: true });
});

// ---------------------------------------------------------------- Notifications (users)
function visibleNotifications(req, maxAge) {
  return {
    isActive: true,
    createdAt: { $gte: new Date(req.user.createdAt.getTime() - 30 * 86400000) }, // new accounts see the last 30 days
    minAge: { $not: { $gt: maxAge } }, // also matches older notifications without minAge
    $or: [{ audience: 'all' }, { audience: 'user', user: req.user._id }],
  };
}

// GET /api/notifications → { items, unread }
export const myNotifications = asyncHandler(async (req, res) => {
  const profile = await activeProfile(req).catch(() => null);
  const q = visibleNotifications(req, profile ? maxAgeOf(profile) : 18);
  const [items, unread] = await Promise.all([
    Notification.find(q).sort({ createdAt: -1 }).limit(30).lean(),
    Notification.countDocuments({ ...q, readBy: { $ne: req.user._id } }),
  ]);
  res.set('Cache-Control', 'private, no-store');
  res.json({
    success: true,
    data: {
      unread,
      items: items.map((n) => ({
        id: n._id.toString(), title: n.title, message: n.message, type: n.type, link: n.link,
        createdAt: n.createdAt, read: n.readBy.some((u) => u.equals(req.user._id)),
      })),
    },
  });
});

export const markRead = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) throw ApiError.notFound('Notification not found');
  await Notification.updateOne({ _id: req.params.id, $or: [{ audience: 'all' }, { user: req.user._id }] }, { $addToSet: { readBy: req.user._id } });
  res.json({ success: true });
});

export const markAllRead = asyncHandler(async (req, res) => {
  const profile = await activeProfile(req).catch(() => null);
  const r = await Notification.updateMany({ ...visibleNotifications(req, profile ? maxAgeOf(profile) : 18), readBy: { $ne: req.user._id } }, { $addToSet: { readBy: req.user._id } });
  res.json({ success: true, data: { marked: r.modifiedCount } });
});
