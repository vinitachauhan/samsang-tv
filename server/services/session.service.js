import crypto from 'node:crypto';
import { config } from '../config/env.js';
import { Session } from '../models/Session.js';
import { ApiError } from '../utils/ApiError.js';
import { hashToken, randomToken } from '../utils/tokens.js';

export const REFRESH_COOKIE = 'stv_rt';
const REFRESH_MS = config.REFRESH_TOKEN_DAYS * 24 * 60 * 60 * 1000;

const cookieOptions = () => ({
  httpOnly: true,
  secure: config.isProd || config.COOKIE_SAMESITE === 'none',
  sameSite: config.COOKIE_SAMESITE,
  path: '/api/auth',
  maxAge: REFRESH_MS,
});

export function setRefreshCookie(res, token) {
  res.cookie(REFRESH_COOKIE, token, cookieOptions());
}

export function clearRefreshCookie(res) {
  const { maxAge, ...opts } = cookieOptions();
  res.clearCookie(REFRESH_COOKIE, opts);
}

export async function createSession(user, req, family = crypto.randomUUID()) {
  const token = randomToken();
  await Session.create({
    user: user._id,
    tokenHash: hashToken(token),
    family,
    userAgent: (req.get('user-agent') || '').slice(0, 300),
    ip: req.ip,
    expiresAt: new Date(Date.now() + REFRESH_MS),
  });
  return token;
}

// Two tabs (or a page load racing an API call) can refresh with the same cookie at the same
// moment. A token that was *rotated* less than this long ago, in a chain that is still alive,
// is treated as such a concurrent request instead of theft.
const REUSE_GRACE_MS = 30 * 1000;

// Refresh-token rotation with reuse detection: a token can be used exactly once.
// If an already-used token shows up again (outside the grace window, or after logout /
// password reset), the whole login chain is revoked.
export async function rotateSession(rawToken, req) {
  if (!rawToken) throw ApiError.unauthorized('Login required', 'NO_REFRESH');
  const tokenHash = hashToken(rawToken);
  const now = new Date();

  // atomic: only one request can rotate a given token
  const session = await Session.findOneAndUpdate({ tokenHash, revokedAt: null }, { revokedAt: now, rotatedAt: now }, { new: false });
  if (session) {
    if (session.expiresAt < now) throw ApiError.unauthorized('Session expired', 'REFRESH_EXPIRED');
    return { userId: session.user, family: session.family };
  }

  const used = await Session.findOne({ tokenHash });
  if (!used) throw ApiError.unauthorized('Session not found', 'INVALID_REFRESH');
  const concurrent = used.rotatedAt && now - used.rotatedAt < REUSE_GRACE_MS
    && (await Session.exists({ family: used.family, revokedAt: null, expiresAt: { $gt: now } }));
  if (concurrent) return { userId: used.user, family: used.family };

  await Session.updateMany({ family: used.family, revokedAt: null }, { revokedAt: now });
  throw ApiError.unauthorized('Session reuse detected, please login again', 'REFRESH_REUSED');
}

export async function revokeSession(rawToken) {
  if (!rawToken) return;
  await Session.updateOne({ tokenHash: hashToken(rawToken), revokedAt: null }, { revokedAt: new Date() });
}

export async function revokeAllSessions(userId) {
  await Session.updateMany({ user: userId, revokedAt: null }, { revokedAt: new Date() });
}
