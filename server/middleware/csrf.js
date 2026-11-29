import { ApiError } from '../utils/ApiError.js';

// /auth/refresh, /auth/logout use the refresh cookie. With SameSite=None (client and API on
// different domains) a foreign site could trigger them. Requiring a custom header forces a CORS
// preflight, which only allowed origins pass.
export function requireXhr(req, res, next) {
  if (req.get('x-requested-with') === 'XMLHttpRequest') return next();
  return next(ApiError.forbidden('Missing X-Requested-With header'));
}
