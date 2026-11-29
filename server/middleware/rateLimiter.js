import rateLimit from 'express-rate-limit';
import { config } from '../config/env.js';
import { getSettings } from '../services/settings.service.js';

// Limits are read from System Settings on every request, so a Super Admin can change
// them from the panel without restarting the server.
export const apiLimiter = rateLimit({
  windowMs: config.RATE_LIMIT_WINDOW_MS,
  limit: () => getSettings().security?.apiRateLimit ?? config.RATE_LIMIT_MAX,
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
