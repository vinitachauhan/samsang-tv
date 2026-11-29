import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { getPlayback, serveMedia } from '../controllers/media.controller.js';
import { deleteHistory, listHistory, progressSchema, saveProgress } from '../controllers/watchHistory.controller.js';
import { optionalAuth, protect } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';

export const playbackRoutes = Router();
playbackRoutes.get('/:key', optionalAuth, getPlayback);

export const watchHistoryRoutes = Router();
watchHistoryRoutes.use(protect);
watchHistoryRoutes.get('/', listHistory);
watchHistoryRoutes.post('/', validate(progressSchema), saveProgress);
watchHistoryRoutes.delete('/', deleteHistory);
watchHistoryRoutes.delete('/:id', deleteHistory);

// Segments are requested every few seconds while watching, so this limit is generous.
const mediaLimiter = rateLimit({ windowMs: 60 * 1000, limit: 1200, standardHeaders: 'draft-7', legacyHeaders: false });
export const mediaRoutes = Router();
mediaRoutes.get('/:token/*', mediaLimiter, serveMedia);
