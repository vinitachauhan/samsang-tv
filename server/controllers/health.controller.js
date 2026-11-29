import { dbMode, dbStatus } from '../config/db.js';

export function getHealth(req, res) {
  const db = dbStatus();
  res.json({
    success: true,
    data: {
      api: 'ok',
      database: db,
      databaseMode: dbMode(),
      uptime: Math.round(process.uptime()),
      timestamp: new Date().toISOString(),
    },
  });
}
