import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import mongoose from 'mongoose';
import { config } from './env.js';

mongoose.set('strictQuery', true);

const RETRY_MS = 10_000;
let memoryServer = null;
let mode = 'none';

export function dbStatus() {
  const states = ['disconnected', 'connected', 'connecting', 'disconnecting'];
  const state = states[mongoose.connection.readyState] ?? 'unknown';
  if (mode === 'none' && state === 'disconnected') return 'not_configured';
  return state;
}

export const dbMode = () => mode; // 'atlas' | 'local-dev' | 'none'

const DEV_PORT = 27027;

// Development without MONGODB_URI: start a local MongoDB whose data persists in server/.devdb.
// If one is already running (e.g. `npm run dev` while a script runs), reuse it.
async function startDevDatabase() {
  const existing = `mongodb://127.0.0.1:${DEV_PORT}/samsang_tv`;
  try {
    const probe = await mongoose.createConnection(existing, { serverSelectionTimeoutMS: 1500 }).asPromise();
    await probe.close();
    return existing;
  } catch {
    /* not running yet - start it below */
  }
  const { MongoMemoryServer } = await import('mongodb-memory-server');
  const dbPath = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../.devdb');
  fs.mkdirSync(dbPath, { recursive: true });
  memoryServer = await MongoMemoryServer.create({
    instance: { dbPath, storageEngine: 'wiredTiger', port: DEV_PORT },
  });
  return memoryServer.getUri('samsang_tv');
}

export async function connectDB() {
  let uri = config.MONGODB_URI;
  try {
    if (!uri) {
      if (config.isProd) throw new Error('MONGODB_URI is required in production');
      console.warn('[db] MONGODB_URI not set - starting local dev database (data in server/.devdb)');
      uri = await startDevDatabase();
      mode = 'local-dev';
    } else {
      mode = 'atlas';
    }
    await mongoose.connect(uri, { serverSelectionTimeoutMS: 8000 });
    console.log(`[db] Connected to MongoDB "${mongoose.connection.name}" (${mode})`);
    return true;
  } catch (err) {
    console.error(`[db] Connection failed: ${err.message}. Retrying in ${RETRY_MS / 1000}s`);
    setTimeout(connectDB, RETRY_MS);
    return false;
  }
}

// Local dev only: if we were using a dev database started by ANOTHER process (e.g. a script
// that ran while the server restarted) and that process exits, start our own and reconnect.
let closing = false;
let recovering = false;
mongoose.connection.on('disconnected', () => {
  if (closing || recovering || mode !== 'local-dev' || memoryServer) return;
  recovering = true;
  setTimeout(async () => {
    try {
      if (mongoose.connection.readyState === 1) return; // came back by itself
      console.warn('[db] Local dev database went away - starting it again');
      await mongoose.disconnect().catch(() => {});
      await connectDB();
    } finally {
      recovering = false;
    }
  }, 3000).unref();
});

export async function disconnectDB() {
  closing = true;
  await mongoose.connection.close();
  if (memoryServer) await memoryServer.stop({ doCleanup: false });
}
