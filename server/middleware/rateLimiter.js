import rateLimit from 'express-rate-limit';
import { config } from '../config/env.js';
import { getSettings } from '../services/settings.service.js';

// Limits are read from System Settings on every request, so a Super Admin can change
// them from the panel without restarting the server.
// On a developer's own machine (not production, request from localhost) the general limit is
// skipped: test runs and local browsing share one IP and would otherwise lock each other out.
const LOOPBACK = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);
const localDev = (req) => !config.isProd && LOOPBACK.has(req.ip);

export const apiLimiter = rateLimit({
  windowMs: config.RATE_LIMIT_WINDOW_MS,
  limit: () => getSettings().security?.apiRateLimit ?? config.RATE_LIMIT_MAX,
  skip: localDev,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { success: false, message: 'Too many requests, please try again later.' },
});

// Stricter limiter for login / register / password reset
export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: () => getSettings().security?.authRateLimit ?? 20,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { success: false, message: 'Too many attempts, please try again in 15 minutes.' },
});
