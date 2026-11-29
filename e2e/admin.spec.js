// Admin + Super Admin journeys (runs as the Super Admin from server/.env).
import { expect, test } from '@playwright/test';
import { useSession } from './session.js';

useSession('admin');

const ADMIN_PAGES = [
  ['/admin', 'Dashboard'], ['/admin/movies', 'Movies'], ['/admin/tv-shows', 'TV Serials'], ['/admin/web-series', 'Web Series'],
  ['/admin/approvals', 'Content Approval'], ['/admin/videos', 'Videos & Processing'], ['/admin/taxonomy', 'Categories, Genres & Languages'],
  ['/admin/live', 'Live TV channels'], ['/admin/users', 'Users'], ['/admin/ads', 'Advertisements'], ['/admin/notifications', 'Notifications'],
  ['/admin/reviews', 'Reviews & Comments'], ['/admin/reports', 'Content Reports'],
];
const SUPER_PAGES = [
  ['', 'Super Admin Dashboard'], ['/admins', 'Admin Management'], ['/roles', 'Roles & Permissions'], ['/settings/site', 'Website Settings'],
  ['/settings/ads', 'Advertisement Settings'], ['/settings/api', 'API Settings'], ['/settings/security', 'Security Settings'], ['/storage', 'Storage Management'],
  ['/backups', 'Database Backup'], ['/activity', 'Activity Logs'], ['/health', 'System Health'], ['/analytics', 'Analytics & Reports'],
];

test('every Admin Panel page opens', async ({ page }) => {
  for (const [url, heading] of ADMIN_PAGES) {
    await page.goto(url);
    await expect(page.getByRole('heading', { name: heading, exact: true })).toBeVisible();
  }
});

test('every Super Admin page opens', async ({ page }) => {
  for (const [url, heading] of SUPER_PAGES) {
    await page.goto(`/super-admin${url}`);
    await expect(page.getByRole('heading', { name: heading, exact: true })).toBeVisible();
  }
});

test('create → season → episode → publish → public → delete', async ({ page }) => {
  const title = `E2E Series ${Date.now()}`;
  await page.goto('/admin/web-series/new');
  await page.getByLabel('Title *').fill(title);
  await page.getByLabel('Release year *').fill('2025');
  await page.getByRole('button', { name: 'Drama', exact: true }).click();
  await page.getByLabel('Licence *').fill('CC BY 4.0 - E2E');
  await page.getByRole('button', { name: 'Create Web Series' }).click();
  await expect(page).toHaveURL(/\/admin\/web-series\/[a-f0-9]{24}$/);
  await page.getByRole('button', { name: /Add season 1/ }).click();
  await page.getByRole('button', { name: 'Episode', exact: true }).click();
  await page.getByRole('dialog').getByLabel('Title *').fill('E2E Pilot');
  await page.getByRole('dialog').getByLabel('Duration (min) *').fill('20');
  await page.getByRole('dialog').getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('E2E Pilot')).toBeVisible();
  await page.getByLabel('Status').selectOption('published');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByText(/^Saved/).first()).toBeVisible();

  const slug = title.toLowerCase().replace(/\s+/g, '-');
  await page.goto(`/title/${slug}`);
  await expect(page.getByText('E2E Pilot')).toBeVisible();

  await page.goto('/admin/web-series');
  await page.getByPlaceholder('Title search karein…').fill('E2E Series');
  await page.locator('tr', { hasText: title }).getByTitle('Delete').click();
  await page.getByRole('dialog').getByRole('button', { name: /Yes, continue/ }).click();
  await expect(page.locator('tr', { hasText: title })).toHaveCount(0);
});

test('announcement banner from Website Settings reaches visitors', async ({ page, browser }) => {
  const text = `E2E notice ${Date.now()}`;
  await page.goto('/super-admin/settings/site');
  await page.getByLabel('Announcement banner').fill(text);
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Settings saved').first()).toBeVisible();
  const guest = await browser.newPage();
  await guest.goto('/');
  await expect(guest.getByText(text)).toBeVisible();
  await guest.close();
  await page.getByLabel('Announcement banner').fill('');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Settings saved').first()).toBeVisible();
});
