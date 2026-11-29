import { Router } from 'express';
import * as users from '../controllers/user.controller.js';
import * as profiles from '../controllers/profile.controller.js';
import { protect } from '../middleware/auth.js';
import { avatarUpload } from '../middleware/upload.js';
import { validate } from '../middleware/validate.js';
import {
  changePasswordSchema, profileSchema, profileUpdateSchema, updateMeSchema,
} from '../validators/auth.schemas.js';

export const userRoutes = Router();
userRoutes.use(protect);
userRoutes.patch('/me', validate(updateMeSchema), users.updateMe);
userRoutes.patch('/me/password', validate(changePasswordSchema), users.changePassword);
userRoutes.post('/me/avatar', avatarUpload, users.uploadAvatar);
userRoutes.delete('/me/avatar', users.deleteAvatar);

export const profileRoutes = Router();
profileRoutes.use(protect);
profileRoutes.get('/', profiles.listProfiles);
profileRoutes.post('/', validate(profileSchema), profiles.createProfile);
profileRoutes.patch('/:id', validate(profileUpdateSchema), profiles.updateProfile);
profileRoutes.delete('/:id', profiles.deleteProfile);
