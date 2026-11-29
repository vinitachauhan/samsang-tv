// Logs in once per role and saves the browser session (refresh cookie) for the specs.
// Creates a dedicated e2e user so real accounts are never touched.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
export const STATE = { user: path.join(ROOT, '.auth/user.json'), admin: path.join(ROOT, '.auth/superadmin.json') };
export const E2E_USER = { name: 'E2E Viewer', email: 'e2e.viewer@example.com', password: 'e2ePass123' };

function superAdminCreds() {
  const env = fs.readFileSync(path.join(ROOT, '../server/.env'), 'utf8');
  const get = (k) => env.match(new RegExp(`^${k}=(.*)$`, 'm'))?.[1]?.trim();
  return { email: get('SUPERADMIN_EMAIL'), password: get('SUPERADMIN_PASSWORD') };
}

async function saveSession(baseURL, email, password, file) {
  const browser = await chromium.launch({ channel: 'chrome' });
  const page = await browser.newPage({ baseURL });
  const r = await page.request.post('/api/auth/login', { data: { email, password } });
  if (!r.ok()) throw new Error(`E2E login failed for ${email}: ${r.status()} ${await r.text()}`);
  await page.context().storageState({ path: file });
  await browser.close();
}

export default async function globalSetup(config) {
  const baseURL = config.projects[0].use.baseURL;
  fs.mkdirSync(path.dirname(STATE.user), { recursive: true });

  // dedicated viewer account (ignore "already exists")
  const browser = await chromium.launch({ channel: 'chrome' });
  const ctx = await browser.newContext({ baseURL });
  await ctx.request.post('/api/auth/register', { data: E2E_USER });
  await browser.close();

  await saveSession(baseURL, E2E_USER.email, E2E_USER.password, STATE.user);
  const sa = superAdminCreds();
  await saveSession(baseURL, sa.email, sa.password, STATE.admin);
}
