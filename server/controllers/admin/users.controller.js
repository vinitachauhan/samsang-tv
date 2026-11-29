import mongoose from 'mongoose';
import { User } from '../../models/User.js';
import { Profile } from '../../models/Profile.js';
import { Session } from '../../models/Session.js';
import { WatchHistory } from '../../models/WatchHistory.js';
import { Notification, Report, Review } from '../../models/engagement.js';
import { revokeAllSessions } from '../../services/session.service.js';
import { Reaction, SearchHistory, Watchlist } from '../../models/personal.js';
import { ApiError } from '../../utils/ApiError.js';
import { asyncHandler } from '../../utils/asyncHandler.js';

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const row = (u) => ({
  id: u._id.toString(), name: u.name, email: u.email, role: u.role, status: u.status,
  isEmailVerified: u.isEmailVerified, avatar: u.avatar, preferredLanguage: u.preferredLanguage,
  lastLoginAt: u.lastLoginAt, createdAt: u.createdAt,
});

async function targetUser(req) {
  if (!mongoose.isValidObjectId(req.params.id)) throw ApiError.notFound('User not found');
  const user = await User.findById(req.params.id);
  if (!user) throw ApiError.notFound('User not found');
  return user;
}

// Admins manage normal users. Only a Super Admin may act on admins, and nobody on a Super Admin or themselves.
function assertCanManage(req, user, action) {
  if (user._id.equals(req.user._id)) throw ApiError.badRequest(`You cannot ${action} yourself`);
  if (user.role === 'superadmin') throw ApiError.forbidden('This action is not allowed on a Super Admin');
  if (user.role === 'admin' && req.user.role !== 'superadmin') throw ApiError.forbidden('Only a Super Admin can manage admins');
}

// GET /api/admin/users?search=&role=&status=&page=&limit=
export const listUsers = asyncHandler(async (req, res) => {
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(100, Number(req.query.limit) || 20);
  const q = {};
  if (req.query.search) {
    const re = new RegExp(escapeRe(String(req.query.search).slice(0, 60)), 'i');
    q.$or = [{ name: re }, { email: re }];
  }
  if (['user', 'admin', 'superadmin'].includes(req.query.role)) q.role = req.query.role;
  if (['active', 'blocked'].includes(req.query.status)) q.status = req.query.status;
  const [items, total] = await Promise.all([
    User.find(q).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
    User.countDocuments(q),
  ]);
  res.json({ success: true, data: { items: items.map(row), total, page, pages: Math.max(1, Math.ceil(total / limit)) } });
});

// GET /api/admin/users/:id  (profile + activity)
export const getUser = asyncHandler(async (req, res) => {
  const user = await targetUser(req);
  const [profiles, sessions, history, reviews, reports] = await Promise.all([
    Profile.find({ user: user._id }).lean(),
    Session.find({ user: user._id, revokedAt: null, expiresAt: { $gt: new Date() } }).sort({ updatedAt: -1 }).lean(),
    WatchHistory.find({ user: user._id }).sort({ lastWatchedAt: -1 }).limit(25).lean(),
    Review.find({ user: user._id }).sort({ createdAt: -1 }).limit(10).lean(),
    Report.countDocuments({ user: user._id }),
  ]);
  const profileName = new Map(profiles.map((p) => [p._id.toString(), p.name]));
  res.json({
    success: true,
    data: {
      user: row(user),
      profiles: profiles.map((p) => ({ id: p._id.toString(), name: p.name, type: p.type, kidsAgeLimit: p.kidsAgeLimit })),
      sessions: sessions.map((s) => ({ userAgent: s.userAgent, ip: s.ip, lastUsed: s.updatedAt, expiresAt: s.expiresAt })),
      history: history.map((h) => ({
        contentId: h.contentId, season: h.season, episode: h.episode, position: h.position, duration: h.duration,
        completed: h.completed, lastWatchedAt: h.lastWatchedAt, profile: profileName.get(h.profile.toString()) ?? '-',
      })),
      reviews: reviews.map((r) => ({ id: r._id.toString(), contentTitle: r.contentTitle, rating: r.rating, text: r.text, status: r.status, createdAt: r.createdAt })),
      reportsCount: reports,
    },
  });
});

// PATCH /api/admin/users/:id  { name?, isEmailVerified?, preferredLanguage? }  (roles: Super Admin, Phase 8)
export const updateUser = asyncHandler(async (req, res) => {
  const user = await targetUser(req);
  if (!user._id.equals(req.user._id)) assertCanManage(req, user, 'edit');
  user.set(req.body);
  await user.save();
  res.json({ success: true, data: { user: row(user) } });
});

export const setBlocked = (blocked) => asyncHandler(async (req, res) => {
  const user = await targetUser(req);
  assertCanManage(req, user, blocked ? 'block' : 'unblock');
  user.status = blocked ? 'blocked' : 'active';
  if (blocked) {
    user.tokenVersion += 1; // kick out immediately
    await revokeAllSessions(user._id);
  }
  await user.save();
  res.json({ success: true, data: { user: row(user) } });
});

export const deleteUser = asyncHandler(async (req, res) => {
  const user = await targetUser(req);
  assertCanManage(req, user, 'delete');
  await Promise.all([
    Profile.deleteMany({ user: user._id }),
    Session.deleteMany({ user: user._id }),
    WatchHistory.deleteMany({ user: user._id }),
    Review.deleteMany({ user: user._id }),
    Watchlist.deleteMany({ user: user._id }),
    Reaction.deleteMany({ user: user._id }),
    SearchHistory.deleteMany({ user: user._id }),
    Notification.deleteMany({ audience: 'user', user: user._id }),
    Report.updateMany({ user: user._id }, { $unset: { user: 1 } }),
  ]);
  await user.deleteOne();
  res.json({ success: true, data: { deleted: user._id.toString() } });
});
