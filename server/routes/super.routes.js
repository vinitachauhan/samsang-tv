import { Router } from 'express';
import { authorize, protect } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { auditWrites } from '../services/audit.service.js';
import * as admins from '../controllers/super/admins.controller.js';
import * as sys from '../controllers/super/system.controller.js';

// Super Admin only: full system control. Every write is recorded in the audit log.
const router = Router();
router.use(protect, authorize('superadmin'), auditWrites('super'));

router.get('/permissions', admins.listPermissions);
router.get('/roles', admins.listRoles);
router.post('/roles', validate(admins.roleSchema), admins.createRole);
router.put('/roles/:id', validate(admins.roleSchema.partial()), admins.updateRole);
router.delete('/roles/:id', admins.deleteRole);

router.get('/admins', admins.listAdmins);
router.post('/admins', validate(admins.createAdminSchema), admins.createAdmin);
router.patch('/admins/:userId', validate(admins.updateAdminSchema), admins.updateAdmin);
router.delete('/admins/:userId', admins.removeAdmin);

router.get('/settings', sys.getAllSettings);
router.put('/settings', validate(sys.settingsSchema), sys.saveSettings);
router.post('/security/logout-all', sys.logoutEveryone);

router.get('/audit', sys.listAudit);
router.get('/health', sys.health);
router.get('/storage', sys.storage);
router.post('/storage/cleanup', sys.cleanupStorage);

router.get('/backups', sys.listBackups);
router.post('/backups', sys.createBackup);
router.get('/backups/:name/download', sys.downloadBackup);
router.delete('/backups/:name', sys.deleteBackup);

router.get('/analytics', sys.analytics);
router.get('/analytics/export', sys.exportCsv);

export default router;
