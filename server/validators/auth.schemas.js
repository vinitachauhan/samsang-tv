import { z } from 'zod';

export const LANGUAGES = ['Hindi', 'English', 'Tamil', 'Telugu', 'Bengali', 'Punjabi', 'Bhojpuri', 'Marathi', 'Kannada', 'Malayalam', 'Gujarati'];

const email = z.string().trim().toLowerCase().email('Enter a valid email').max(254);
const password = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(72, 'Password must be at most 72 characters')
  .regex(/[A-Za-z]/, 'Password must contain a letter')
  .regex(/\d/, 'Password must contain a number');
const name = z.string().trim().min(2, 'Name must be at least 2 characters').max(60);

export const registerSchema = z.object({ name, email, password, preferredLanguage: z.enum(LANGUAGES).optional() });
export const loginSchema = z.object({ email, password: z.string().min(1, 'Enter your password').max(72) });
export const emailOnlySchema = z.object({ email });
export const passwordOnlySchema = z.object({ password: z.string().min(1, 'Enter your password').max(72) });
export const tokenSchema = z.object({ token: z.string().min(20).max(200) });
export const resetPasswordSchema = z.object({ token: z.string().min(20).max(200), password });

export const updateMeSchema = z
  .object({ name: name.optional(), preferredLanguage: z.enum(LANGUAGES).optional() })
  .refine((v) => Object.keys(v).length > 0, 'Send at least one field to update');

export const changePasswordSchema = z.object({ currentPassword: z.string().min(1).max(72), newPassword: password });

export const PROFILE_TYPES = ['adult', 'kids', 'family'];
export const KIDS_AGE_LIMITS = [3, 7, 12];

export const profileSchema = z.object({
  name: z.string().trim().min(1, 'Enter a profile name').max(30),
  type: z.enum(PROFILE_TYPES),
  avatarColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  language: z.enum(LANGUAGES).optional(),
  kidsAgeLimit: z.coerce.number().refine((n) => KIDS_AGE_LIMITS.includes(n)).optional(),
});
export const profileUpdateSchema = profileSchema.partial();
