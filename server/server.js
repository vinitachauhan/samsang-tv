import { config } from './config/env.js';
import { connectDB, disconnectDB } from './config/db.js';
import { ensureSuperAdmin } from './services/seed.service.js';
import { seedIfEmpty } from './seed/seedContent.js';
import { failInterruptedJobs } from './services/videoQueue.js';
import { seedRbac } from './controllers/super/admins.controller.js';
import { loadSettings } from './services/settings.service.js';
import { startDailyEpisodes } from './services/dailyEpisodes.service.js';
import app from './app.js';

const server = app.listen(config.PORT, () => {
  console.log(`[api] Samsang TV API running on http://localhost:${config.PORT} (${config.NODE_ENV})`);
});
server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') console.error(`[api] Port ${config.PORT} is already in use - stop the other server first.`);
  else console.error('[api]', err);
  process.exit(1);
});

connectDB().then(async (ok) => {
  if (!ok) return;
  await ensureSuperAdmin().catch((e) => console.error('[seed]', e.message));
  await seedIfEmpty().catch((e) => console.error('[seed] content:', e.message));
  await failInterruptedJobs().catch(() => {});
  await seedRbac().catch((e) => console.error('[seed] rbac:', e.message));
  await loadSettings().catch((e) => console.error('[settings]', e.message));
  startDailyEpisodes();
});

let shuttingDown = false;
async function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`[api] ${signal} received, shutting down`);
  setTimeout(() => process.exit(0), 3000).unref(); // never hang a restart
  server.close();
  server.closeAllConnections?.();
  await disconnectDB().catch(() => {});
  process.exit(0);
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('unhandledRejection', (err) => console.error('[api] Unhandled rejection:', err));
