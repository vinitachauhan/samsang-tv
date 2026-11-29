import 'dotenv/config';
import crypto from 'node:crypto';
import { z } from 'zod';

const optionalStr = z.string().optional().default('');

const schema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().int().positive().default(5000),
  CLIENT_URL: z.string().default('http://localhost:5173'),
  MONGODB_URI: optionalStr,

  JWT_ACCESS_SECRET: optionalStr,
  ACCESS_TOKEN_TTL: z.string().default('15m'),
  REFRESH_TOKEN_DAYS: z.coerce.number().int().positive().default(7),
  COOKIE_SAMESITE: z.enum(['lax', 'strict', 'none']).default('lax'),

  SMTP_HOST: optionalStr,
  SMTP_PORT: z.coerce.number().int().positive().default(587),
  SMTP_USER: optionalStr,
  SMTP_PASS: optionalStr,
  EMAIL_FROM: z.string().default('Samsang TV <no-reply@samsang.tv>'),

  SUPERADMIN_NAME: z.string().default('Super Admin'),
  SUPERADMIN_EMAIL: optionalStr,
  SUPERADMIN_PASSWORD: optionalStr,

  // Video storage: 'local' (server/media-store) or 's3' (AWS S3 / Cloudflare R2 / any S3-compatible)
  STORAGE_DRIVER: z.enum(['local', 's3']).default('local'),
  S3_ENDPOINT: optionalStr, // R2: https://<account-id>.r2.cloudflarestorage.com
  S3_REGION: z.string().default('auto'),
  S3_BUCKET: optionalStr,
  S3_ACCESS_KEY_ID: optionalStr,
  S3_SECRET_ACCESS_KEY: optionalStr,
  MEDIA_SIGNING_SECRET: optionalStr,
  MEDIA_URL_TTL_SECONDS: z.coerce.number().int().positive().default(6 * 60 * 60),
  FFMPEG_PATH: optionalStr,

  RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(15 * 60 * 1000),
  RATE_LIMIT_MAX: z.coerce.number().int().positive().default(1000),
  TRUST_PROXY: z.coerce.number().int().min(0).max(5).default(1),
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  console.error('Invalid environment variables:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

const env = parsed.data;
const isProd = env.NODE_ENV === 'production';

if (isProd) {
  const missing = ['MONGODB_URI', 'JWT_ACCESS_SECRET'].filter((k) => !env[k]);
  if (missing.length) {
    console.error(`Missing required env vars in production: ${missing.join(', ')}`);
    process.exit(1);
  }
  if (env.JWT_ACCESS_SECRET.length < 32) {
    console.error('JWT_ACCESS_SECRET must be at least 32 characters');
    process.exit(1);
  }
  if (!env.MEDIA_SIGNING_SECRET || env.MEDIA_SIGNING_SECRET.length < 32) {
    console.error('MEDIA_SIGNING_SECRET (min 32 chars) is required in production');
    process.exit(1);
  }
} else {
  if (!env.JWT_ACCESS_SECRET) {
    env.JWT_ACCESS_SECRET = crypto.randomBytes(48).toString('hex');
    console.warn('[env] JWT_ACCESS_SECRET not set - using a temporary secret (logins reset on restart)');
  }
  if (!env.MEDIA_SIGNING_SECRET) {
    env.MEDIA_SIGNING_SECRET = crypto.randomBytes(48).toString('hex');
    console.warn('[env] MEDIA_SIGNING_SECRET not set - using a temporary secret (video links reset on restart)');
  }
}

if (env.STORAGE_DRIVER === 's3') {
  const missing = ['S3_BUCKET', 'S3_ACCESS_KEY_ID', 'S3_SECRET_ACCESS_KEY'].filter((k) => !env[k]);
  if (missing.length) {
    console.error(`STORAGE_DRIVER=s3 needs: ${missing.join(', ')}`);
    process.exit(1);
  }
}

export const config = {
  ...env,
  isProd,
  clientOrigins: env.CLIENT_URL.split(',').map((s) => s.trim()).filter(Boolean),
  appUrl: env.CLIENT_URL.split(',')[0].trim(),
};
