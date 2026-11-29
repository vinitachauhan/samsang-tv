import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import * as p from '../controllers/personal.controller.js';
import { optionalAuth, protect } from '../middleware/auth.js';

const router = Router();

// Live suggestions fire on every keystroke (debounced), so they get their own generous limit.
const searchLimiter = rateLimit({ windowMs: 60 * 1000, limit: 120, standardHeaders: 'draft-7', legacyHeaders: false, message: { success: false, message: 'Searching too fast. Please wait a moment.' } });

router.get('/watchlist', protect, p.getWatchlist);
router.post('/watchlist', protect, p.addToWatchlist);
router.delete('/watchlist/:id', protect, p.removeFromWatchlist);

router.get('/titles/:slug/reaction', optionalAuth, p.getReaction);
router.put('/titles/:slug/reaction', protect, p.setReaction);
router.get('/reactions/liked', protect, p.likedTitles);

router.get('/search', searchLimiter, optionalAuth, p.doSearch);
router.get('/search/suggest', searchLimiter, optionalAuth, p.doSuggest);
router.get('/search/popular', optionalAuth, p.doPopular);
router.get('/search/history', protect, p.getHistory);
router.delete('/search/history', protect, p.clearHistory);

router.get('/notifications', protect, p.myNotifications);
router.post('/notifications/read-all', protect, p.markAllRead);
router.post('/notifications/:id/read', protect, p.markRead);

export default router;
