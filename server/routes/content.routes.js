import { Router } from 'express';
import * as read from '../controllers/catalog.controller.js';
import * as write from '../controllers/content.controller.js';
import { authorize, optionalAuth, protect, requirePermission as can } from '../middleware/auth.js';
import { auditWrites } from '../services/audit.service.js';
import { validate } from '../middleware/validate.js';
import * as s from '../validators/content.schemas.js';
import * as eng from '../controllers/engagement.controller.js';

const router = Router();
const staff = [protect, authorize('admin'), auditWrites('content')];
const admin = [...staff, can('content:manage')];
const taxonomyAdmin = [...staff, can('taxonomy:manage')];
const liveAdmin = [...staff, can('live:manage')];

// ---- Titles: /movies, /tv-shows, /web-series -----------------------------------------
const SECTIONS = [
  ['movies', 'movie', s.movieSchema, s.movieUpdateSchema],
  ['tv-shows', 'tv', s.showSchema, s.showUpdateSchema],
  ['web-series', 'web-series', s.showSchema, s.showUpdateSchema],
];
for (const [path, type, createSchema, updateSchema] of SECTIONS) {
  router.get(`/${path}`, optionalAuth, validate(s.listQuerySchema, 'query'), read.listByType(type));
  router.get(`/${path}/:slug`, optionalAuth, read.getDetail(type));
  router.post(`/${path}`, ...admin, validate(createSchema), write.createTitle(type));
  router.put(`/${path}/:id`, ...admin, validate(updateSchema), write.updateTitle(type));
  router.delete(`/${path}/:id`, ...admin, write.deleteTitle(type));
  if (type !== 'movie') router.post(`/${path}/:id/seasons`, ...admin, validate(s.seasonSchema), write.createSeason(type));
}

// ---- Seasons & episodes ----------------------------------------------------------------
router.put('/seasons/:id', ...admin, validate(s.seasonUpdateSchema), write.updateSeason);
router.delete('/seasons/:id', ...admin, write.deleteSeason);
router.post('/seasons/:id/episodes', ...admin, validate(s.episodeSchema), write.createEpisode);
router.get('/episodes/:id', ...admin, write.getEpisode);
router.put('/episodes/:id', ...admin, validate(s.episodeUpdateSchema), write.updateEpisode);
router.delete('/episodes/:id', ...admin, write.deleteEpisode);

// ---- Cross-type reads ------------------------------------------------------------------
router.get('/titles', optionalAuth, read.getMany);
router.get('/titles/:slug', optionalAuth, read.getDetail(null));
router.get('/titles/:slug/similar', optionalAuth, read.getSimilar);
router.post('/titles/:slug/view', read.addView);
router.get('/titles/:slug/reviews', optionalAuth, eng.listReviews);
router.put('/titles/:slug/reviews', protect, validate(eng.reviewSchema), eng.upsertReview);
router.delete('/titles/:slug/reviews', protect, eng.deleteMyReview);
router.post('/reports', eng.reportLimiter, optionalAuth, validate(eng.reportSchema), eng.createReport);
router.get('/home', optionalAuth, read.getHome);
router.get('/kids', optionalAuth, read.getKids);
router.get('/live-channels', optionalAuth, read.getLive);
router.get('/filters', read.getFilters);

// ---- Taxonomy --------------------------------------------------------------------------
const crud = (path, ctrl, createSchema, updateSchema = createSchema.partial?.() ?? createSchema) => {
  router.get(`/${path}`, optionalAuth, ctrl.list);
  router.post(`/${path}`, ...taxonomyAdmin, validate(createSchema), ctrl.create);
  router.put(`/${path}/:id`, ...taxonomyAdmin, validate(updateSchema), ctrl.update);
  router.delete(`/${path}/:id`, ...taxonomyAdmin, ctrl.remove);
};
crud('genres', write.genres, s.genreSchema);
crud('languages', write.languages, s.languageSchema);
crud('categories', write.categories, s.categorySchema, s.categoryUpdateSchema);
router.post('/live-channels', ...liveAdmin, validate(s.liveChannelSchema), write.liveChannelsCrud.create);
router.put('/live-channels/:id', ...liveAdmin, validate(s.liveChannelUpdateSchema), write.liveChannelsCrud.update);
router.delete('/live-channels/:id', ...liveAdmin, write.liveChannelsCrud.remove);

export default router;
