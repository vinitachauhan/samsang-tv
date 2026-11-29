import { Router } from 'express';
import mongoose from 'mongoose';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { optionalAuth } from '../middleware/auth.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { ApiError } from '../utils/ApiError.js';
import { adConfigFor, pickAd, trackAd } from '../services/ads.service.js';

const router = Router();
const eventLimiter = rateLimit({ windowMs: 60 * 1000, limit: 60, standardHeaders: 'draft-7', legacyHeaders: false });
const noStore = (res) => res.set('Cache-Control', 'private, no-store');

// GET /api/ads/config → which ad breaks apply to this viewer (all false for Kids)
router.get('/config', optionalAuth, (req, res) => {
  noStore(res);
  res.json({ success: true, data: adConfigFor(req) });
});

// GET /api/ads/serve?placement=pre-roll|mid-roll|post-roll|home-banner → { ad | null }
router.get('/serve', optionalAuth, asyncHandler(async (req, res) => {
  const placement = z.enum(['pre-roll', 'mid-roll', 'post-roll', 'home-banner']).parse(req.query.placement);
  noStore(res);
  res.json({ success: true, data: { ad: await pickAd(req, placement) } });
}));

// POST /api/ads/:id/event { type: impression | click }
router.post('/:id/event', eventLimiter, optionalAuth, asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) throw ApiError.notFound('Ad not found');
  const type = z.enum(['impression', 'click']).parse(req.body?.type);
  res.json({ success: true, data: { counted: await trackAd(req, req.params.id, type) } });
}));

export default router;
