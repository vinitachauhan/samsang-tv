import { getSettings } from '../services/settings.service.js';
import { verifyAccessToken } from '../utils/tokens.js';

// Paths that keep working during maintenance so admins can log in and switch it off.
const ALWAYS_OPEN = [/^\/health$/, /^\/auth\//, /^\/settings\/public$/, /^\/admin\//, /^\/super\//];

// When maintenance mode is on, everyone except admins / super admins gets 503.
export function maintenanceGate(req, res, next) {
  const { site } = getSettings();
  if (!site.maintenanceMode || ALWAYS_OPEN.some((re) => re.test(req.path))) return next();
  const header = req.headers.authorization || '';
  if (header.startsWith('Bearer ')) {
    try {
      const { role } = verifyAccessToken(header.slice(7));
      if (role === 'admin' || role === 'superadmin') return next();
    } catch { /* expired / invalid → treat as visitor */ }
  }
  res.set('Retry-After', '600');
  return res.status(503).json({ success: false, code: 'MAINTENANCE', message: site.maintenanceMessage });
}
