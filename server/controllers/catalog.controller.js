import { TITLE_MODELS } from '../models/content.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { cached } from '../utils/cache.js';
import { hasPermission } from '../middleware/auth.js';
import * as catalog from '../services/catalog.service.js';

const isAdmin = (req) => ['admin', 'superadmin'].includes(req.user?.role);
const listSlugs = (v) => String(v || '').split(',').map((s) => s.trim().toLowerCase()).filter((s) => /^[a-z0-9-]{1,100}$/.test(s));

// Responses depend on the viewer (maturity), so only private caching is allowed.
// `Vary` stops a browser from reusing one profile's cached rows for another profile.
// `no-cache` = the browser revalidates every time (cheap 304 via ETag), so admin changes show
// immediately; the heavy lifting is the server-side cache, which writes clear.
const privateCache = (res) => {
  res.set('Cache-Control', 'private, no-cache');
  res.vary('Authorization');
  res.vary('X-Profile-Id');
};

// GET /api/movies | /api/tv-shows | /api/web-series
export const listByType = (type) => asyncHandler(async (req, res) => {
  const q = req.validated.query;
  const adminView = q.admin === '1' && isAdmin(req) && ((await hasPermission(req, 'content:manage')) || (await hasPermission(req, 'content:publish')));
  const params = { ...q, type, maxAge: req.maxAge, adminView };
  const result = adminView
    ? await catalog.listTitles(params)
    : await cached(`list:${type}:${req.maxAge}:${JSON.stringify(q)}`, 60_000, () => catalog.listTitles(params));
  if (!adminView) privateCache(res);
  res.json({ success: true, data: result });
});

// GET /api/movies/:slug (type-specific) and GET /api/titles/:slug (any type)
export const getDetail = (type) => asyncHandler(async (req, res) => {
  const r = await catalog.getTitleDetail(String(req.params.slug).toLowerCase(), req.maxAge);
  if (!r || (type && r.item?.type !== type)) throw ApiError.notFound('Title not found');
  if (r.restricted) return res.status(403).json({ success: false, code: 'RESTRICTED', message: 'This content is not available for this profile' });
  privateCache(res);
  return res.json({ success: true, data: { item: r.item } });
});

// GET /api/titles?ids=a,b,c  (watchlist, continue watching)
export const getMany = asyncHandler(async (req, res) => {
  const items = await catalog.getTitlesBySlugs(listSlugs(req.query.ids), req.maxAge);
  res.json({ success: true, data: { items } });
});

export const getSimilar = asyncHandler(async (req, res) => {
  privateCache(res);
  res.json({ success: true, data: { items: await catalog.similarTitles(String(req.params.slug).toLowerCase(), req.maxAge) } });
});

// POST /api/titles/:slug/view  (counted once per playback start)
export const addView = asyncHandler(async (req, res) => {
  const slug = String(req.params.slug).toLowerCase();
  for (const Model of Object.values(TITLE_MODELS)) {
    const r = await Model.updateOne({ slug, status: 'published' }, { $inc: { views: 1 } });
    if (r.matchedCount) return res.json({ success: true });
  }
  throw ApiError.notFound('Title not found');
});

export const getHome = asyncHandler(async (req, res) => {
  privateCache(res);
  res.json({ success: true, data: await catalog.homeSections(req.maxAge, listSlugs(req.query.seed).slice(0, 30)) });
});

export const getKids = asyncHandler(async (req, res) => {
  privateCache(res);
  res.json({ success: true, data: await catalog.kidsContent(req.maxAge) });
});

export const getLive = asyncHandler(async (req, res) => {
  privateCache(res);
  res.json({ success: true, data: { items: await catalog.liveChannels(req.maxAge) } });
});

export const getFilters = asyncHandler(async (req, res) => {
  const type = req.query.type;
  if (!TITLE_MODELS[type]) throw ApiError.badRequest('type: movie | tv | web-series');
  const [options, categories] = await Promise.all([catalog.filterOptions(type), catalog.listCategories(type)]);
  res.set('Cache-Control', 'public, no-cache');
  res.json({ success: true, data: { ...options, categories } });
});
