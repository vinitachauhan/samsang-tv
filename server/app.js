import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import morgan from 'morgan';
import mongoSanitize from 'express-mongo-sanitize';
import { config } from './config/env.js';
import { apiLimiter } from './middleware/rateLimiter.js';
import { errorHandler, notFound } from './middleware/errorHandler.js';
import routes from './routes/index.js';
import { UPLOAD_ROOT, uploadsFromBucket } from './services/uploads.service.js';
import { mediaRoutes } from './routes/media.routes.js';
import { maintenanceGate } from './middleware/maintenance.js';

const app = express();

app.disable('x-powered-by');
// Proxy hops in front of the app: 1 = Render only, 2 = Vercel rewrite -> Render (see docs/DEPLOYMENT.md).
// Needed so req.ip is the visitor's IP (rate limits, audit log), not the proxy's.
app.set('trust proxy', config.TRUST_PROXY);

app.use(helmet());
app.use(
  cors({
    origin(origin, cb) {
      // allow same-origin / server-to-server requests with no Origin header
      if (!origin || config.clientOrigins.includes(origin)) return cb(null, true);
      return cb(new Error('Not allowed by CORS'));
    },
    credentials: true,
  }),
);
app.use(compression());
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));
app.use(cookieParser());
app.use(mongoSanitize()); // strips $ and . operators from user input (NoSQL injection)
if (config.NODE_ENV === 'development') app.use(morgan('dev'));

// Uploaded avatars (Phase 5 moves media to R2/S3 + CDN). Only images are ever written here.
app.use(
  '/uploads',
  (req, res, next) => {
    res.set('Cross-Origin-Resource-Policy', 'cross-origin');
    res.set('X-Content-Type-Options', 'nosniff');
    next();
  },
  express.static(UPLOAD_ROOT, { index: false, dotfiles: 'deny', maxAge: '30d', immutable: true }), // upload names are unique → safe to cache long
  uploadsFromBucket, // not on local disk (e.g. after a redeploy) → serve from R2 / S3
);

// Signed HLS media (/media/<token>/...). Token checked on every file request.
app.use(
  '/media',
  (req, res, next) => {
    res.set('Cross-Origin-Resource-Policy', 'cross-origin');
    next();
  },
  mediaRoutes,
);

app.use('/api', apiLimiter, maintenanceGate, routes);

app.use(notFound);
app.use(errorHandler);

export default app;
