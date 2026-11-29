import { Router } from 'express';
import * as auth from '../controllers/auth.controller.js';
import { protect } from '../middleware/auth.js';
import { authLimiter } from '../middleware/rateLimiter.js';
import { validate } from '../middleware/validate.js';
import { requireXhr } from '../middleware/csrf.js';
import {
  emailOnlySchema, loginSchema, passwordOnlySchema, registerSchema, resetPasswordSchema, tokenSchema,
} from '../validators/auth.schemas.js';

const router = Router();

router.post('/register', authLimiter, validate(registerSchema), auth.register);
router.post('/login', authLimiter, validate(loginSchema), auth.login);
router.post('/refresh', requireXhr, auth.refresh);
router.post('/logout', requireXhr, auth.logout);
router.post('/logout-all', protect, auth.logoutAll);
router.get('/me', protect, auth.me);
router.post('/forgot-password', authLimiter, validate(emailOnlySchema), auth.forgotPassword);
router.post('/reset-password', authLimiter, validate(resetPasswordSchema), auth.resetPassword);
router.post('/verify-email', authLimiter, validate(tokenSchema), auth.verifyEmail);
router.post('/resend-verification', authLimiter, protect, auth.resendVerification);
router.post('/verify-password', authLimiter, protect, validate(passwordOnlySchema), auth.verifyPassword);

export default router;
