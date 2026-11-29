import { Router } from 'express';
import { getHealth } from '../controllers/health.controller.js';
import authRoutes from './auth.routes.js';
import { profileRoutes, userRoutes } from './user.routes.js';
import { authorize, protect } from '../middleware/auth.js';
import { playbackRoutes, watchHistoryRoutes } from './media.routes.js';
import contentRoutes from './content.routes.js';
import adminRoutes from './admin.routes.js';
import superRoutes from './super.routes.js';
import personalRoutes from './personal.routes.js';
import adsRoutes from './ads.routes.js';
import { publicSettings } from '../services/settings.service.js';

const router = Router();

router.get('/health', getHealth);
router.get('/settings/public', (req, res) => {
  res.set('Cache-Control', 'no-cache');
  res.json({ success: true, data: publicSettings() });
});
router.use('/auth', authRoutes);
router.use('/users', userRoutes);
router.use('/profiles', profileRoutes);
router.use('/playback', playbackRoutes);
router.use('/watch-history', watchHistoryRoutes);
router.use('/ads', adsRoutes);
router.use('/admin', adminRoutes);
router.use('/', personalRoutes);
router.use('/super', superRoutes);
router.use('/', contentRoutes);

// RBAC check endpoints
router.get('/admin/access', protect, authorize('admin'), (req, res) => res.json({ success: true, data: { role: req.user.role } }));
router.get('/super-admin/access', protect, authorize('superadmin'), (req, res) => res.json({ success: true, data: { role: req.user.role } }));

export default router;
