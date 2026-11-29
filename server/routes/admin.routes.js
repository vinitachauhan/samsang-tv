import { Router } from 'express';
import { z } from 'zod';
import { authorize, protect, requirePermission as can } from '../middleware/auth.js';
import { auditWrites } from '../services/audit.service.js';
import * as approvals from '../controllers/admin/approval.controller.js';
import { validate } from '../middleware/validate.js';
import { adVideoUpload, imageUpload, subtitleUpload, videoUpload } from '../middleware/upload.js';
import { getStats } from '../controllers/admin/dashboard.controller.js';
import * as users from '../controllers/admin/users.controller.js';
import * as media from '../controllers/admin/media.controller.js';
import * as eng from '../controllers/admin/engagement.controller.js';
import { getTitleForEdit, liveChannelsCrud } from '../controllers/content.controller.js';
import { LANGUAGES } from '../validators/auth.schemas.js';

// Admin (or super admin) only. Each route also needs the matching module permission
// from the admin's role, and every successful write is recorded in the audit log.
const router = Router();
router.use(protect, authorize('admin'), auditWrites('admin'));

router.get('/stats', can('dashboard:view'), getStats);

// Users
const userUpdate = z.object({
  name: z.string().trim().min(2).max(60).optional(),
  isEmailVerified: z.boolean().optional(),
  preferredLanguage: z.enum(LANGUAGES).optional(),
}).strict('Only name, isEmailVerified and preferredLanguage can be changed here. Roles are managed in the Super Admin panel.').refine((v) => Object.keys(v).length, 'Send at least one field to update');
router.get('/users', can('users:view', 'users:manage'), users.listUsers);
router.get('/users/:id', can('users:view', 'users:manage'), users.getUser);
router.patch('/users/:id', can('users:manage'), validate(userUpdate), users.updateUser);
router.post('/users/:id/block', can('users:manage'), users.setBlocked(true));
router.post('/users/:id/unblock', can('users:manage'), users.setBlocked(false));
router.delete('/users/:id', can('users:manage'), users.deleteUser);

// Content (full records incl. drafts; writes live in content.routes.js)
router.get('/titles/:type/:id', can('content:manage', 'content:publish'), getTitleForEdit);
// Content approval (titles waiting for a publisher)
router.get('/approvals', can('content:publish'), approvals.listPending);
router.post('/approvals/:type/:id/approve', can('content:publish'), approvals.approve);
router.post('/approvals/:type/:id/reject', can('content:publish'), approvals.reject);
router.get('/live-channels', can('live:manage'), (req, res, next) => { req.query.all = '1'; next(); }, liveChannelsCrud.list);

// Videos & uploads
router.get('/videos', can('videos:manage', 'content:manage'), media.listVideos);
router.post('/videos', can('videos:manage'), videoUpload, media.uploadVideo);
router.delete('/videos/:key', can('videos:manage'), media.deleteVideo);
router.post('/videos/:key/subtitles', can('videos:manage'), subtitleUpload, media.addSubtitle);
router.delete('/videos/:key/subtitles/:lang', can('videos:manage'), media.removeSubtitle);
router.post('/uploads/ad-video', can('ads:manage'), adVideoUpload, media.uploadAdVideo);
router.post('/uploads/image', can('content:manage', 'ads:manage'), imageUpload, media.uploadImage);

// Ads
router.get('/ads', can('ads:manage'), eng.listAds);
router.post('/ads', can('ads:manage'), validate(eng.adSchema), eng.createAd);
router.put('/ads/:id', can('ads:manage'), validate(eng.adSchema.partial()), eng.updateAd);
router.delete('/ads/:id', can('ads:manage'), eng.deleteAd);

// Notifications
router.get('/notifications', can('notifications:manage'), eng.listNotifications);
router.post('/notifications', can('notifications:manage'), validate(eng.notificationSchema), eng.createNotification);
router.delete('/notifications/:id', can('notifications:manage'), eng.deleteNotification);

// Moderation
router.get('/reviews', can('reviews:moderate'), eng.listReviews);
router.patch('/reviews/:id', can('reviews:moderate'), eng.moderateReview);
router.delete('/reviews/:id', can('reviews:moderate'), eng.deleteReview);
router.get('/reports', can('reports:manage'), eng.listReports);
router.patch('/reports/:id', can('reports:manage'), eng.updateReport);

export default router;
