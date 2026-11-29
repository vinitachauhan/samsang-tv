import bcrypt from 'bcrypt';
import { config } from '../config/env.js';
import { User } from '../models/User.js';
import { Profile } from '../models/Profile.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { hashToken, randomToken, signAccessToken } from '../utils/tokens.js';
import { sendPasswordResetEmail, sendVerificationEmail } from '../services/email.service.js';
import { permissionsFor } from '../middleware/auth.js';
import { logEvent } from '../services/audit.service.js';
import { getSettings } from '../services/settings.service.js';
import {
  REFRESH_COOKIE, clearRefreshCookie, createSession, revokeAllSessions, revokeSession, rotateSession, setRefreshCookie,
} from '../services/session.service.js';

const VERIFY_TTL = 24 * 60 * 60 * 1000;
const MAX_FAILED_LOGINS = 8;
const LOCK_MS = 15 * 60 * 1000;
const RESET_TTL = 30 * 60 * 1000;
// Used to keep login timing similar whether or not the email exists
const DUMMY_HASH = bcrypt.hashSync('timing-safe-dummy-password', 12);

const listProfiles = async (userId) => (await Profile.find({ user: userId }).sort({ createdAt: 1 })).map((p) => p.toPublic());

// In development without SMTP, return the email link in the response so the flow is testable.
const devLink = (result) => (!config.isProd && !result.delivered ? { devLink: result.url } : {});

async function issueVerification(user) {
  const token = randomToken(32);
  user.emailVerifyTokenHash = hashToken(token);
  user.emailVerifyExpires = new Date(Date.now() + VERIFY_TTL);
  await user.save();
  return sendVerificationEmail(user, token);
}

async function authResponse(res, req, user, status = 200, extra = {}, family) {
  const refreshToken = await createSession(user, req, family);
  setRefreshCookie(res, refreshToken);
  res.status(status).json({
    success: true,
    data: { user: { ...user.toPublic(), permissions: await permissionsFor(user) }, profiles: await listProfiles(user._id), accessToken: signAccessToken(user), ...extra },
  });
}

export const register = asyncHandler(async (req, res) => {
  const { name, email, password, preferredLanguage } = req.body;
  if (!getSettings().site.allowSignups) throw ApiError.forbidden('New sign-ups are closed right now. Please try again later.');
  if (await User.exists({ email })) throw ApiError.conflict('An account with this email already exists. Please log in.');

  const user = await User.create({ name, email, password, preferredLanguage });
  await Profile.create({ user: user._id, name: name.split(' ')[0].slice(0, 30), type: 'adult', isDefault: true, language: user.preferredLanguage });
  const mail = await issueVerification(user);

  await authResponse(res, req, user, 201, devLink(mail));
});

export const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;
  const user = await User.findOne({ email }).select('+password +failedLogins +lockUntil');
  if (user?.lockUntil && user.lockUntil > new Date()) {
    throw new ApiError(429, 'Too many wrong passwords. This account is locked for 15 minutes, or reset it with "Forgot password".');
  }
  const ok = await bcrypt.compare(password, user?.password ?? DUMMY_HASH);
  if (user && !ok) {
    user.failedLogins = (user.failedLogins ?? 0) + 1;
    if (user.failedLogins >= MAX_FAILED_LOGINS) {
      user.lockUntil = new Date(Date.now() + LOCK_MS);
      user.failedLogins = 0;
      req.user = user;
      logEvent(req, 'auth.account_locked', { resource: 'auth' });
      req.user = undefined;
    }
    await user.save();
  }
  if (!user || !ok) {
    if (user && user.role !== 'user') logEvent(req, 'auth.admin_login_failed', { actorEmail: email, resource: 'auth' });
    throw ApiError.unauthorized('Wrong email or password', 'BAD_CREDENTIALS');
  }
  if (user.status === 'blocked') throw ApiError.forbidden('Your account has been blocked. Please contact support.');

  user.lastLoginAt = new Date();
  user.failedLogins = 0;
  user.lockUntil = undefined;
  await user.save();
  if (user.role !== 'user') {
    req.user = user;
    logEvent(req, 'auth.admin_login', { resource: 'auth' });
  }
  await authResponse(res, req, user);
});

export const refresh = asyncHandler(async (req, res) => {
  try {
    const { userId, family } = await rotateSession(req.cookies[REFRESH_COOKIE], req);
    const user = await User.findById(userId);
    if (!user) throw ApiError.unauthorized('Account not found', 'INVALID_REFRESH');
    if (user.status === 'blocked') throw ApiError.forbidden('Your account has been blocked');
    await authResponse(res, req, user, 200, {}, family);
  } catch (err) {
    clearRefreshCookie(res);
    throw err;
  }
});

export const logout = asyncHandler(async (req, res) => {
  await revokeSession(req.cookies[REFRESH_COOKIE]);
  clearRefreshCookie(res);
  res.json({ success: true, message: 'Logged out' });
});

export const logoutAll = asyncHandler(async (req, res) => {
  req.user.tokenVersion += 1;
  await req.user.save();
  await revokeAllSessions(req.user._id);
  clearRefreshCookie(res);
  res.json({ success: true, message: 'Logged out from all devices' });
});

export const me = asyncHandler(async (req, res) => {
  res.json({ success: true, data: { user: { ...req.user.toPublic(), permissions: await permissionsFor(req.user) }, profiles: await listProfiles(req.user._id) } });
});

export const forgotPassword = asyncHandler(async (req, res) => {
  const user = await User.findOne({ email: req.body.email });
  let extra = {};
  if (user && user.status === 'active') {
    const token = randomToken(32);
    user.passwordResetTokenHash = hashToken(token);
    user.passwordResetExpires = new Date(Date.now() + RESET_TTL);
    await user.save();
    extra = devLink(await sendPasswordResetEmail(user, token));
  }
  // Same response whether or not the account exists (prevents email enumeration)
  res.json({ success: true, message: 'If this email is registered, a password reset link has been sent.', ...extra });
});

export const resetPassword = asyncHandler(async (req, res) => {
  const user = await User.findOne({
    passwordResetTokenHash: hashToken(req.body.token),
    passwordResetExpires: { $gt: new Date() },
  });
  if (!user) throw ApiError.badRequest('This reset link is invalid or has expired. Please request a new one.');

  user.password = req.body.password;
  user.failedLogins = 0;
  user.lockUntil = undefined;
  user.passwordResetTokenHash = undefined;
  user.passwordResetExpires = undefined;
  user.tokenVersion += 1; // log out everywhere
  await user.save();
  await revokeAllSessions(user._id);
  clearRefreshCookie(res);
  res.json({ success: true, message: 'Password changed. Please log in with your new password.' });
});

export const verifyEmail = asyncHandler(async (req, res) => {
  const user = await User.findOne({
    emailVerifyTokenHash: hashToken(req.body.token),
    emailVerifyExpires: { $gt: new Date() },
  });
  if (!user) throw ApiError.badRequest('This verification link is invalid or has expired.');

  user.isEmailVerified = true;
  user.emailVerifyTokenHash = undefined;
  user.emailVerifyExpires = undefined;
  await user.save();
  res.json({ success: true, message: 'Email verified!' });
});

// Parental gate: re-confirm the account password before leaving a Kids profile.
export const verifyPassword = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id).select('+password');
  if (!(await user.comparePassword(req.body.password))) throw ApiError.unauthorized('Wrong password', 'BAD_PASSWORD');
  res.json({ success: true, message: 'Verified' });
});

export const resendVerification = asyncHandler(async (req, res) => {
  if (req.user.isEmailVerified) throw ApiError.badRequest('Email is already verified');
  const mail = await issueVerification(req.user);
  res.json({ success: true, message: 'Verification email sent.', ...devLink(mail) });
});
