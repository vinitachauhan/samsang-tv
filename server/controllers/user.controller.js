import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { User } from '../models/User.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { signAccessToken } from '../utils/tokens.js';
import { sniffImageType } from '../middleware/upload.js';
import { createSession, revokeAllSessions, setRefreshCookie } from '../services/session.service.js';
import { UPLOAD_ROOT, persistUpload, removeUpload } from '../services/uploads.service.js';

export { UPLOAD_ROOT };
const AVATAR_DIR = path.join(UPLOAD_ROOT, 'avatars');

export const updateMe = asyncHandler(async (req, res) => {
  Object.assign(req.user, req.body); // body is whitelisted by updateMeSchema
  await req.user.save();
  res.json({ success: true, data: { user: req.user.toPublic() } });
});

export const changePassword = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id).select('+password');
  if (!(await user.comparePassword(req.body.currentPassword))) throw ApiError.badRequest('Current password is wrong');

  user.password = req.body.newPassword;
  user.tokenVersion += 1;
  await user.save();
  // Sign out every other device, keep this one logged in with fresh tokens
  await revokeAllSessions(user._id);
  setRefreshCookie(res, await createSession(user, req));
  res.json({ success: true, message: 'Password changed. You have been logged out on your other devices.', data: { accessToken: signAccessToken(user) } });
});

async function removeOldAvatar(url) {
  if (!url?.startsWith('/uploads/avatars/')) return;
  await removeUpload(path.join('avatars', path.basename(url))).catch(() => {});
}

export const uploadAvatar = asyncHandler(async (req, res) => {
  if (!req.file) throw ApiError.badRequest('Send an image file (field name: avatar)');
  const ext = sniffImageType(req.file.buffer);
  if (!ext) throw ApiError.badRequest('This file is not a valid JPG, PNG or WEBP image');

  await fs.mkdir(AVATAR_DIR, { recursive: true });
  const filename = `${req.user._id}-${crypto.randomBytes(6).toString('hex')}.${ext}`;
  await fs.writeFile(path.join(AVATAR_DIR, filename), req.file.buffer);
  await persistUpload(path.join('avatars', filename));

  await removeOldAvatar(req.user.avatar);
  req.user.avatar = `/uploads/avatars/${filename}`;
  await req.user.save();
  res.json({ success: true, data: { user: req.user.toPublic() } });
});

export const deleteAvatar = asyncHandler(async (req, res) => {
  await removeOldAvatar(req.user.avatar);
  req.user.avatar = '';
  await req.user.save();
  res.json({ success: true, data: { user: req.user.toPublic() } });
});
