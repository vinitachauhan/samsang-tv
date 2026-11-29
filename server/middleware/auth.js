import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import { User } from '../models/User.js';
import { Profile } from '../models/Profile.js';
import { ApiError } from '../utils/ApiError.js';
import { verifyAccessToken } from '../utils/tokens.js';

// Requires a valid "Authorization: Bearer <access token>". Loads the user on every request
// so blocked users and revoked tokens (tokenVersion) are rejected immediately.
export async function protect(req, res, next) {
  try {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : null;
    if (!token) throw ApiError.unauthorized('Login required', 'NO_TOKEN');

    let payload;
    try {
      payload = verifyAccessToken(token);
    } catch (err) {
      if (err instanceof jwt.TokenExpiredError) throw ApiError.unauthorized('Session expired', 'TOKEN_EXPIRED');
      throw ApiError.unauthorized('Invalid token', 'INVALID_TOKEN');
    }

    const user = await User.findById(payload.sub);
    if (!user || user.tokenVersion !== payload.tv) throw ApiError.unauthorized('Session is no longer valid', 'INVALID_TOKEN');
    if (user.status === 'blocked') throw ApiError.forbidden('Your account has been blocked');

    req.user = user;
    next();
  } catch (err) {
    next(err);
  }
}

// Like protect, but anonymous requests are allowed. Also resolves the viewer's
// maturity limit (req.maxAge) from the active profile sent in the X-Profile-Id header:
// kids → their parental-control age, family → 13, adult / guest → 18.
// A client may only *lower* the limit further with ?maxAge=.
export async function optionalAuth(req, res, next) {
  req.maxAge = 18;
  try {
    const header = req.headers.authorization || '';
    if (header.startsWith('Bearer ')) {
      try {
        const payload = verifyAccessToken(header.slice(7));
        const user = await User.findById(payload.sub);
        if (user && user.tokenVersion === payload.tv && user.status !== 'blocked') req.user = user;
      } catch (err) {
        if (err instanceof jwt.TokenExpiredError) throw ApiError.unauthorized('Session expired', 'TOKEN_EXPIRED');
      }
    }
    const profileId = req.get('x-profile-id');
    if (req.user && profileId && mongoose.isValidObjectId(profileId)) {
      const profile = await Profile.findOne({ _id: profileId, user: req.user._id }).lean();
      if (profile) {
        req.profile = profile;
        if (profile.type === 'kids') req.maxAge = profile.kidsAgeLimit ?? 7;
        else if (profile.type === 'family') req.maxAge = 13;
      }
    }
    const asked = Number(req.query.maxAge);
    if (Number.isFinite(asked) && asked >= 0 && asked < req.maxAge) req.maxAge = asked;
    next();
  } catch (err) {
    next(err);
  }
}

// Role-based access: authorize('admin', 'superadmin'). Superadmin always passes.
export const authorize = (...roles) => (req, res, next) => {
  if (!req.user) return next(ApiError.unauthorized());
  if (req.user.role === 'superadmin' || roles.includes(req.user.role)) return next();
  return next(ApiError.forbidden('You do not have permission for this action'));
};

// ---------------------------------------------------------------- RBAC permissions
import { Admin, PERMISSION_KEYS } from '../models/rbac.js';

// Effective permissions: superadmin → all, admin → its role's, user → none.
export async function permissionsFor(user) {
  if (!user) return [];
  if (user.role === 'superadmin') return PERMISSION_KEYS;
  if (user.role !== 'admin') return [];
  const admin = await Admin.findOne({ user: user._id }).populate('role', 'permissions name').lean();
  return admin?.role?.permissions ?? [];
}

async function ensurePermissions(req) {
  if (!req.permissions) req.permissions = await permissionsFor(req.user);
  return req.permissions;
}

// requirePermission('users:manage')  - any one of the listed permissions is enough.
export const requirePermission = (...keys) => async (req, res, next) => {
  try {
    if (!req.user) throw ApiError.unauthorized();
    const perms = await ensurePermissions(req);
    if (keys.some((k) => perms.includes(k))) return next();
    throw ApiError.forbidden('Your role does not have access to this module');
  } catch (err) {
    return next(err);
  }
};

export const hasPermission = async (req, key) => (await ensurePermissions(req)).includes(key);
