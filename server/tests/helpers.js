// Shared test harness: a throw-away in-memory MongoDB per test file (never the dev database),
// the real Express app, seeded catalog / roles / settings, and small request helpers.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import request from 'supertest';

// Use the same cached mongod binary as `npm run dev` (no second download)
const BINARY_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../node_modules/.cache/mongodb-memory-server');

process.env.NODE_ENV = 'test';
process.env.MONGODB_URI = '';
process.env.SMTP_HOST = ''; // email links are returned as devLink instead of being sent

let mongod;
let app;

export async function setup() {
  mongod = await MongoMemoryServer.create({ binary: { downloadDir: BINARY_DIR } });
  await mongoose.connect(mongod.getUri('samsang_test'));
  ({ default: app } = await import('../app.js'));
  const { seedContent } = await import('../seed/seedContent.js');
  const { seedRbac } = await import('../controllers/super/admins.controller.js');
  const { loadSettings, updateSettings } = await import('../services/settings.service.js');
  await seedContent({ log: () => {} });
  await seedRbac();
  await loadSettings();
  // every request comes from 127.0.0.1 - lift the IP limits so the suite isn't throttled
  await updateSettings({ security: { apiRateLimit: 100000, authRateLimit: 1000 } });
  return app;
}

export async function teardown() {
  await mongoose.disconnect();
  await mongod?.stop();
}

export const api = () => request(app);

// Create a user directly in the database and log in through the API.
export async function makeUser({ email = `u${Date.now()}${Math.random().toString(36).slice(2, 6)}@test.dev`, name = 'Test User', role = 'user', password = 'pass12345' } = {}) {
  const { User } = await import('../models/User.js');
  const { Profile } = await import('../models/Profile.js');
  const user = await User.create({ name, email, password, role, isEmailVerified: true });
  await Profile.create({ user: user._id, name: name.split(' ')[0], type: 'adult', isDefault: true });
  if (role === 'admin') {
    const { Admin, Role } = await import('../models/rbac.js');
    await Admin.create({ user: user._id, role: (await Role.findOne({ name: 'Full Admin' }))._id });
  }
  return login(email, password);
}

export async function login(email, password) {
  const r = await api().post('/api/auth/login').send({ email, password });
  if (r.status !== 200) throw new Error(`login failed ${r.status}: ${r.body.message}`);
  const cookie = r.headers['set-cookie']?.find((c) => c.startsWith('stv_rt='))?.split(';')[0];
  return {
    token: r.body.data.accessToken,
    user: r.body.data.user,
    profiles: r.body.data.profiles,
    profileId: r.body.data.profiles.find((p) => p.isDefault)?.id,
    cookie,
    email,
    password,
  };
}

export const auth = (s, profileId) => ({ Authorization: `Bearer ${s.token}`, ...(profileId ? { 'X-Profile-Id': profileId } : {}) });
