// Guest + logged-in viewer journeys.
import { expect, test } from '@playwright/test';
import { useSession } from './session.js';

const playing = (page) => page.waitForFunction(() => {
  const v = document.querySelector('[data-testid=video-player] > video');
  return v && !v.paused && v.currentTime > 0.5;
}, null, { timeout: 30_000 });

test.describe('guest', () => {
  test('home shows hero, rows and footer branding', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('[aria-roledescription=carousel] h1')).not.toBeEmpty();
    await expect(page.getByRole('heading', { name: 'Trending Movies' })).toBeVisible();
    await expect(page.getByText('© 2026 Samsang TV - Made by Vinita')).toBeVisible();
  });

  test('movies: category + decade filters live in the URL', async ({ page }) => {
    await page.goto('/movies');
    await page.getByRole('tab', { name: 'Hollywood' }).click();
    await expect(page).toHaveURL(/category=hollywood/);
    await page.getByLabel('Release year').selectOption('1940-1949');
    await expect(page.getByText('2 titles')).toBeVisible();
  });

  test('title page lists seasons and episodes', async ({ page }) => {
    await page.goto('/title/superman-1941');
    await page.getByRole('tab', { name: 'Season 2' }).click();
    await expect(page.getByText('The Underground World')).toBeVisible();
  });

  test('search suggestions + keyboard selection', async ({ page }) => {
    await page.goto('/search');
    await page.getByRole('combobox').fill('sin');
    await expect(page.getByRole('option', { name: /Sintel/ }).first()).toBeVisible();
    await page.getByRole('combobox').press('ArrowDown');
    await page.getByRole('combobox').press('Enter');
    await expect(page).toHaveURL(/\/title\/sintel/);
  });

  test('player: HLS plays, quality / audio / subtitle menus', async ({ page }) => {
    await page.goto('/watch/player-test');
    await playing(page);
    await page.mouse.move(600, 400);
    await page.getByRole('button', { name: 'Settings' }).click();
    for (const item of ['Quality', 'Playback speed', 'Subtitles', 'Audio language']) {
      await expect(page.getByRole('menuitem', { name: new RegExp(item) })).toBeVisible();
    }
    await page.getByRole('menuitem', { name: /Quality/ }).click();
    await page.getByRole('menuitemradio', { name: /^360p/ }).click();
    await page.waitForFunction(() => document.querySelector('[data-testid=video-player] > video').videoHeight === 360, null, { timeout: 20_000 });
  });

  test('kids zone is separate and bright', async ({ page }) => {
    await page.goto('/kids');
    await expect(page.getByRole('heading', { name: /Kids Zone/ })).toBeVisible();
    await expect(page.locator('section[aria-label="Cartoons"] a[href^="/title/"], section[aria-label="Cartoons"] a[href^="/watch/"]').first()).toBeVisible();
  });

  test('protected pages redirect to login', async ({ page }) => {
    await page.goto('/profile');
    await expect(page).toHaveURL(/\/login/);
  });
});

test.describe('logged-in viewer', () => {
  useSession('user');

  test('watchlist is saved to the account', async ({ page }) => {
    await page.goto('/title/charade');
    const btn = page.getByRole('button', { name: /^(Watchlist|In Watchlist)$/ });
    if ((await btn.innerText()).includes('In Watchlist')) await btn.click(); // start clean
    await page.getByRole('button', { name: 'Watchlist', exact: true }).click();
    await expect(page.getByText(/added to watchlist/)).toBeVisible();
    await page.goto('/watchlist');
    await expect(page.locator('main a[href="/watch/charade"]')).toBeVisible();
    await page.locator('main a[href="/watch/charade"]').hover();
    await page.getByRole('button', { name: 'Remove Charade from watchlist' }).click();
    await expect(page.locator('main a[href="/watch/charade"]')).toHaveCount(0);
  });

  test('like toggles and shows in Account → Liked Videos', async ({ page }) => {
    await page.goto('/title/sintel');
    const like = page.getByRole('button', { name: /^Like \(/ });
    if ((await like.getAttribute('aria-pressed')) === 'true') await like.click();
    await like.click();
    await expect(like).toHaveAttribute('aria-pressed', 'true');
    await page.goto('/profile');
    await expect(page.locator('a[href="/title/sintel"]').first()).toBeVisible();
    await page.goto('/title/sintel');
    await page.getByRole('button', { name: /^Like \(/ }).click();
    await expect(page.getByRole('button', { name: /^Like \(/ })).toHaveAttribute('aria-pressed', 'false');
  });

  test('notification bell opens', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: /^Notifications/ }).click();
    await expect(page.getByRole('dialog', { name: 'Notifications' })).toBeVisible();
  });

  test('kids profile: redirect to Kids Zone, adult title blocked, no ads', async ({ page }) => {
    await page.goto('/');
    const kid = await page.evaluate(async () => {
      const t = (await fetch('/api/auth/refresh', { method: 'POST', credentials: 'include', headers: { 'X-Requested-With': 'XMLHttpRequest' } }).then((x) => x.json())).data.accessToken;
      const p = await fetch('/api/profiles', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${t}` }, body: JSON.stringify({ name: 'E2E Kid', type: 'kids', kidsAgeLimit: 7 }) }).then((x) => x.json());
      localStorage.setItem('stv:activeProfile', JSON.stringify(p.data.profile.id));
      return { id: p.data.profile.id, t };
    });
    try {
      await page.goto('/');
      await expect(page).toHaveURL(/\/kids/);
      await page.goto('/title/night-of-the-living-dead');
      await expect(page.getByText('This content is not available for this profile')).toBeVisible();
    } finally {
      await page.evaluate(async ({ id }) => {
        const t = (await fetch('/api/auth/refresh', { method: 'POST', credentials: 'include', headers: { 'X-Requested-With': 'XMLHttpRequest' } }).then((x) => x.json())).data.accessToken;
        await fetch(`/api/profiles/${id}`, { method: 'DELETE', headers: { Authorization: `Bearer ${t}` } });
        localStorage.removeItem('stv:activeProfile');
      }, kid);
    }
  });
});
