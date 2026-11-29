// End-to-end tests against the running dev servers (`npm run dev`).
//   npm run test:e2e            all specs
//   npx playwright test e2e/responsive.spec.js --project=mobile
// Uses the locally installed Google Chrome (channel "chrome"), so no browser download is needed.
import { defineConfig, devices } from '@playwright/test';

const chrome = { channel: 'chrome', launchOptions: { args: ['--autoplay-policy=no-user-gesture-required'] } };

export default defineConfig({
  testDir: './e2e',
  outputDir: './e2e/.results',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1, // one dev database → keep tests ordered and independent of each other
  retries: 0,
  reporter: [['list'], ['html', { outputFolder: 'e2e/.report', open: 'never' }]],
  globalSetup: './e2e/global-setup.js',
  use: {
    baseURL: process.env.E2E_BASE_URL || 'http://localhost:5173',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    ...chrome,
  },
  webServer: {
    command: 'npm run dev',
    url: 'http://localhost:5000/api/health',
    reuseExistingServer: true,
    timeout: 180_000,
  },
  projects: [
    { name: 'desktop', use: { viewport: { width: 1440, height: 900 } }, testIgnore: /responsive/ },
    { name: 'mobile', use: { ...devices['Pixel 7'], ...chrome }, testMatch: /responsive/ },
    { name: 'tablet', use: { viewport: { width: 820, height: 1180 }, hasTouch: true }, testMatch: /responsive/ },
    { name: 'laptop', use: { viewport: { width: 1366, height: 768 } }, testMatch: /responsive/ },
    { name: 'tv', use: { viewport: { width: 1920, height: 1080 } }, testMatch: /responsive/ },
  ],
});
