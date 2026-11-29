import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { config } from '../config/env.js';

export const signAccessToken = (user) =>
  jwt.sign({ sub: user._id.toString(), role: user.role, tv: user.tokenVersion }, config.JWT_ACCESS_SECRET, {
    expiresIn: config.ACCESS_TOKEN_TTL,
    algorithm: 'HS256',
  });

export const verifyAccessToken = (token) => jwt.verify(token, config.JWT_ACCESS_SECRET, { algorithms: ['HS256'] });

// Opaque random tokens (refresh, email verification, password reset). Only the hash is stored.
export const randomToken = (bytes = 48) => crypto.randomBytes(bytes).toString('base64url');
export const hashToken = (token) => crypto.createHash('sha256').update(token).digest('hex');
