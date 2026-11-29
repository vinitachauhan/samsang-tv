import mongoose from 'mongoose';
import { Category, Genre, Language, slugify } from '../models/taxonomy.js';
import { Episode, LiveChannel, Season, SHOW_MODEL_NAME, TITLE_MODELS } from '../models/content.js';
import { WatchHistory } from '../models/WatchHistory.js';
import { Reaction, Watchlist } from '../models/personal.js';
import { Notification } from '../models/engagement.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { clearCache } from '../utils/cache.js';
import { hasPermission } from '../middleware/auth.js';
import { notifyNewEpisode, notifyTitlePublished } from '../services/notify.service.js';

// Admin write APIs for content. All routes here are behind protect + authorize('admin').
// Phase 7 builds the Admin panel UI on top of them; Phase 8 adds per-module permissions + audit logs.

const byIdOrSlug = (v) => (mongoose.isValidObjectId(v) ? { _id: v } : { slug: String(v).toLowerCase() });
const ok = (res, data, status = 200) => {
  clearCache();
  res.status(status).json({ success: true, data });
};

// Accept genre / language names, slugs or ids and turn them into ObjectIds.
async function resolveRefs(Model, values, keyField) {
  if (!values) return undefined;
  const ids = [];
  for (const v of values) {
    const doc = mongoose.isValidObjectId(v)
      ? await Model.findById(v).lean()
      : await Model.findOne({ $or: [{ name: new RegExp(`^${v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') }, { [keyField]: slugify(v) }] }).lean();
    if (!doc) throw ApiError.badRequest(`Unknown ${Model.modelName.toLowerCase()}: ${v}`);
    ids.push(doc._id);
  }
  return ids;
}

// "published" from someone without content:publish becomes "pending" (Content Approval queue)
async function applyPublishRule(req, body, current) {
  if (body.status === 'published' && current !== 'published' && !(await hasPermission(req, 'content:publish'))) {
    body.status = 'pending';
    body.review = { submittedBy: req.user._id, submittedAt: new Date() };
  } else if (body.status === 'pending' && current !== 'pending') {
    body.review = { submittedBy: req.user._id, submittedAt: new Date() };
  }
  return body;
}

async function prepareTitleBody(body) {
  const out = { ...body };
  if (body.genres) out.genres = await resolveRefs(Genre, body.genres, 'slug');
  if (body.languages) out.languages = await resolveRefs(Language, body.languages, 'code');
  return out;
}

async function findTitleOr404(type, id) {
  const doc = await TITLE_MODELS[type].findOne(byIdOrSlug(id));
  if (!doc) throw ApiError.notFound('Title not found');
  return doc;
}

const adminView = (doc) => ({ _id: doc._id.toString(), id: doc.slug, title: doc.title, status: doc.status, ageRating: doc.ageRating, updatedAt: doc.updatedAt });

// ---------------------------------------------------------------- titles
export const createTitle = (type) => asyncHandler(async (req, res) => {
  const body = await applyPublishRule(req, await prepareTitleBody(req.body), null);
  body.slug = body.slug || slugify(body.title);
  if (await TITLE_MODELS[type].exists({ slug: body.slug })) throw ApiError.conflict(`The slug "${body.slug}" is already in use`);
  const doc = await TITLE_MODELS[type].create({ ...body, createdBy: req.user._id });
  if (doc.status === 'published') await notifyTitlePublished(doc, type);
  ok(res, { item: adminView(doc) }, 201);
});

export const updateTitle = (type) => asyncHandler(async (req, res) => {
  const doc = await findTitleOr404(type, req.params.id);
  const body = await applyPublishRule(req, await prepareTitleBody(req.body), doc.status);
  if (body.slug && body.slug !== doc.slug && (await TITLE_MODELS[type].exists({ slug: body.slug }))) throw ApiError.conflict('This slug is already in use');
  const wasPublished = doc.status === 'published';
  doc.set(body);
  await doc.save(); // runs hooks: minAge, publishedAt
  if (!wasPublished && doc.status === 'published') await notifyTitlePublished(doc, type);
  ok(res, { item: adminView(doc) });
});

export const deleteTitle = (type) => asyncHandler(async (req, res) => {
  const doc = await findTitleOr404(type, req.params.id);
  if (type !== 'movie') {
    await Episode.deleteMany({ show: doc._id });
    await Season.deleteMany({ show: doc._id });
  }
  await WatchHistory.deleteMany({ contentId: doc.slug });
  await Promise.all([
    Watchlist.deleteMany({ contentId: doc.slug }),
    Reaction.deleteMany({ contentId: doc.slug }),
    // automatic "new title / new episode" notifications would now point to a missing page
    Notification.deleteMany({ ref: { $in: [`title:${doc.slug}`, new RegExp(`^episode:${doc.slug}:`)] } }),
  ]);
  await doc.deleteOne();
  ok(res, { deleted: doc.slug });
});

// GET /api/admin/titles/:type/:id  - full editable record (drafts included) for the admin forms
export const getTitleForEdit = asyncHandler(async (req, res) => {
  const type = req.params.type;
  if (!TITLE_MODELS[type]) throw ApiError.badRequest('type: movie | tv | web-series');
  const doc = await TITLE_MODELS[type].findOne(byIdOrSlug(req.params.id)).populate('genres', 'name').populate('languages', 'name').lean();
  if (!doc) throw ApiError.notFound('Title not found');
  const item = { ...doc, _id: doc._id.toString(), genres: doc.genres.map((g) => g.name), languages: doc.languages.map((l) => l.name) };
  if (type !== 'movie') {
    const [seasons, episodes] = await Promise.all([
      Season.find({ show: doc._id }).sort({ number: 1 }).lean(),
      Episode.find({ show: doc._id }).sort({ seasonNumber: 1, number: 1 }).lean(),
    ]);
    item.seasons = seasons.map((s) => ({
      ...s,
      _id: s._id.toString(),
      episodes: episodes.filter((e) => e.season.equals(s._id)).map((e) => ({ ...e, _id: e._id.toString() })),
    }));
  }
  res.json({ success: true, data: { item } });
});

// ---------------------------------------------------------------- seasons & episodes
export const createSeason = (type) => asyncHandler(async (req, res) => {
  const show = await findTitleOr404(type, req.params.id);
  if (await Season.exists({ show: show._id, number: req.body.number })) throw ApiError.conflict(`Season ${req.body.number} already exists`);
  const season = await Season.create({ ...req.body, show: show._id, showModel: SHOW_MODEL_NAME[type] });
  ok(res, { season: { id: season._id.toString(), number: season.number } }, 201);
});

async function seasonOr404(id) {
  const season = mongoose.isValidObjectId(id) && (await Season.findById(id));
  if (!season) throw ApiError.notFound('Season not found');
  return season;
}

export const updateSeason = asyncHandler(async (req, res) => {
  const season = await seasonOr404(req.params.id);
  if (req.body.number && req.body.number !== season.number) {
    if (await Season.exists({ show: season.show, number: req.body.number })) throw ApiError.conflict('This season number already exists');
    await Episode.updateMany({ season: season._id }, { seasonNumber: req.body.number });
  }
  season.set(req.body);
  await season.save();
  ok(res, { season: { id: season._id.toString(), number: season.number } });
});

export const deleteSeason = asyncHandler(async (req, res) => {
  const season = await seasonOr404(req.params.id);
  const r = await Episode.deleteMany({ season: season._id });
  await season.deleteOne();
  ok(res, { deletedEpisodes: r.deletedCount });
});

export const createEpisode = asyncHandler(async (req, res) => {
  const season = await seasonOr404(req.params.id);
  if (await Episode.exists({ season: season._id, number: req.body.number })) throw ApiError.conflict(`Episode ${req.body.number} already exists`);
  const show = await mongoose.model(season.showModel).findById(season.show).lean();
  if (!show) throw ApiError.notFound('Show not found');
  const ep = await Episode.create({
    ...req.body,
    ageRating: req.body.ageRating ?? show.ageRating,
    show: season.show, showModel: season.showModel, season: season._id, seasonNumber: season.number,
  });
  await notifyNewEpisode(show, ep);
  ok(res, { episode: { id: ep._id.toString(), number: ep.number, title: ep.title } }, 201);
});

async function episodeOr404(id) {
  const ep = mongoose.isValidObjectId(id) && (await Episode.findById(id));
  if (!ep) throw ApiError.notFound('Episode not found');
  return ep;
}

export const getEpisode = asyncHandler(async (req, res) => {
  const ep = await episodeOr404(req.params.id);
  res.json({ success: true, data: { episode: ep.toObject() } });
});

export const updateEpisode = asyncHandler(async (req, res) => {
  const ep = await episodeOr404(req.params.id);
  if (req.body.number && req.body.number !== ep.number && (await Episode.exists({ season: ep.season, number: req.body.number }))) {
    throw ApiError.conflict('This episode number already exists');
  }
  ep.set(req.body);
  await ep.save();
  ok(res, { episode: { id: ep._id.toString(), number: ep.number, title: ep.title } });
});

export const deleteEpisode = asyncHandler(async (req, res) => {
  const ep = await episodeOr404(req.params.id);
  const show = await mongoose.model(ep.showModel).findById(ep.show).select('slug').lean();
  if (show) await Notification.deleteMany({ ref: `episode:${show.slug}:s${ep.seasonNumber}e${ep.number}` });
  await ep.deleteOne();
  ok(res, { deleted: ep._id.toString() });
});

// ---------------------------------------------------------------- genres / languages / categories / live
const simpleCrud = (Model, { key = 'slug', mapBody = async (b) => b, onDelete } = {}) => ({
  list: asyncHandler(async (req, res) => {
    const adminView = req.query.all === '1' && ['admin', 'superadmin'].includes(req.user?.role);
    const q = adminView ? {} : { isActive: true };
    if (req.query.section) q.section = req.query.section;
    const items = await Model.find(q).sort({ order: 1, name: 1 }).lean();
    // Admin lists must always be fresh; public lists can be cached briefly
    res.set('Cache-Control', adminView ? 'private, no-store' : 'public, no-cache');
    res.json({ success: true, data: { items } });
  }),
  create: asyncHandler(async (req, res) => {
    const doc = await Model.create(await mapBody(req.body));
    ok(res, { item: doc.toObject() }, 201);
  }),
  update: asyncHandler(async (req, res) => {
    const doc = mongoose.isValidObjectId(req.params.id) ? await Model.findById(req.params.id) : await Model.findOne({ [key]: req.params.id });
    if (!doc) throw ApiError.notFound(`${Model.modelName} not found`);
    doc.set(await mapBody(req.body, doc));
    await doc.save();
    ok(res, { item: doc.toObject() });
  }),
  remove: asyncHandler(async (req, res) => {
    const doc = mongoose.isValidObjectId(req.params.id) ? await Model.findById(req.params.id) : await Model.findOne({ [key]: req.params.id });
    if (!doc) throw ApiError.notFound(`${Model.modelName} not found`);
    await onDelete?.(doc);
    await doc.deleteOne();
    ok(res, { deleted: doc._id.toString() });
  }),
});

const pullFromTitles = (field) => async (doc) => {
  await Promise.all(Object.values(TITLE_MODELS).map((M) => M.updateMany({ [field]: doc._id }, { $pull: { [field]: doc._id } })));
  await Category.updateMany({ [`filter.${field}`]: doc._id }, { $pull: { [`filter.${field}`]: doc._id } });
};

export const genres = simpleCrud(Genre, { onDelete: pullFromTitles('genres') });
export const languages = simpleCrud(Language, { key: 'code', onDelete: pullFromTitles('languages') });
export const categories = simpleCrud(Category, {
  mapBody: async (b) => {
    const out = { ...b };
    if (b.filter) {
      out.filter = {
        ...b.filter,
        genres: b.filter.genres ? await resolveRefs(Genre, b.filter.genres, 'slug') : [],
        languages: b.filter.languages ? await resolveRefs(Language, b.filter.languages, 'code') : [],
      };
    }
    if (b.name && !b.slug && !out.slug) out.slug = slugify(b.name);
    return out;
  },
});
export const liveChannelsCrud = simpleCrud(LiveChannel, { mapBody: async (b) => ({ ...b, ...(b.name && !b.slug && { slug: slugify(b.name) }) }) });
