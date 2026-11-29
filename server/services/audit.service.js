import { AuditLog } from '../models/system.js';

// Fields that are safe to copy into a log summary (never passwords / tokens).
const SAFE_FIELDS = ['title', 'name', 'email', 'status', 'key', 'slug', 'number', 'type', 'placement', 'audience', 'role', 'isActive', 'resolutionNote', 'reason'];

function summarize(body) {
  if (!body || typeof body !== 'object') return '';
  return SAFE_FIELDS.filter((k) => body[k] !== undefined && typeof body[k] !== 'object')
    .map((k) => `${k}=${String(body[k]).slice(0, 60)}`)
    .join(', ');
}

export function logEvent(req, action, extra = {}) {
  return AuditLog.create({
    actor: req.user?._id,
    actorEmail: req.user?.email ?? extra.actorEmail,
    actorRole: req.user?.role,
    action,
    method: req.method,
    path: req.originalUrl.split('?')[0].slice(0, 200),
    ip: req.ip,
    userAgent: (req.get('user-agent') || '').slice(0, 300),
    ...extra,
  }).catch((err) => console.error('[audit]', err.message));
}

// Records every successful write (POST / PUT / PATCH / DELETE) made through the router it is mounted on.
// Action name: "<area>.<verb>", e.g. admin.users.block → derived from the matched route.
export function auditWrites(area) {
  return (req, res, next) => {
    if (req.method === 'GET') return next();
    res.on('finish', () => {
      if (res.statusCode >= 400 || !req.user) return;
      const route = (req.route?.path ?? '').replace(/\/:[^/]+/g, '').replace(/^\//, '').replace(/\//g, '.') || 'root';
      const verb = { POST: 'create', PUT: 'update', PATCH: 'update', DELETE: 'delete' }[req.method] ?? req.method.toLowerCase();
      const last = route.split('.').pop();
      const action = ['block', 'unblock', 'approve', 'reject', 'cleanup', 'logout-all', 'subtitles'].includes(last) ? `${area}.${route}` : `${area}.${route}.${verb}`;
      const id = req.params.id ?? req.params.key ?? req.params.slug ?? req.params.userId ?? req.params.name;
      logEvent(req, action, {
        resource: route.split('.')[0],
        resourceId: id ? String(id).slice(0, 100) : undefined,
        summary: summarize(req.body),
        status: res.statusCode,
      });
    });
    return next();
  };
}
