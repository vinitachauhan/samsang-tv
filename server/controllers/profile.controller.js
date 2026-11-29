import mongoose from 'mongoose';
import { MAX_PROFILES, Profile } from '../models/Profile.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';

async function findOwnProfile(req) {
  if (!mongoose.isValidObjectId(req.params.id)) throw ApiError.notFound('Profile not found');
  const profile = await Profile.findOne({ _id: req.params.id, user: req.user._id });
  if (!profile) throw ApiError.notFound('Profile not found');
  return profile;
}

export const listProfiles = asyncHandler(async (req, res) => {
  const profiles = await Profile.find({ user: req.user._id }).sort({ createdAt: 1 });
  res.json({ success: true, data: { profiles: profiles.map((p) => p.toPublic()), max: MAX_PROFILES } });
});

export const createProfile = asyncHandler(async (req, res) => {
  const count = await Profile.countDocuments({ user: req.user._id });
  if (count >= MAX_PROFILES) throw ApiError.badRequest(`An account can have at most ${MAX_PROFILES} profiles`);
  const profile = await Profile.create({ ...req.body, user: req.user._id });
  res.status(201).json({ success: true, data: { profile: profile.toPublic() } });
});

export const updateProfile = asyncHandler(async (req, res) => {
  const profile = await findOwnProfile(req);
  if (profile.isDefault && req.body.type && req.body.type !== 'adult') {
    throw ApiError.badRequest('The main (default) profile must stay an adult profile');
  }
  Object.assign(profile, req.body);
  await profile.save();
  res.json({ success: true, data: { profile: profile.toPublic() } });
});

export const deleteProfile = asyncHandler(async (req, res) => {
  const profile = await findOwnProfile(req);
  if (profile.isDefault) throw ApiError.badRequest('The main profile cannot be deleted');
  const { Watchlist, Reaction, SearchHistory } = await import('../models/personal.js');
  const { WatchHistory } = await import('../models/WatchHistory.js');
  await Promise.all([Watchlist, Reaction, SearchHistory, WatchHistory].map((M) => M.deleteMany({ profile: profile._id })));
  await profile.deleteOne();
  res.json({ success: true, message: 'Profile deleted' });
});
