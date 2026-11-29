// Layout checks on mobile, tablet, laptop and TV sizes (see projects in playwright.config.js).
// For every page: no horizontal scrolling, no element sticking out of the screen, no page errors.
// A full-page screenshot per page is saved in e2e/.results/screens/<project>/ for visual review.
import { expect, test } from '@playwright/test';
import { useSession } from './session.js';

const PUBLIC = ['/', '/movies', '/tv-shows', '/web-series', '/kids', '/live-tv', '/search?q=cary&r=1', '/title/superman-1941', '/watch/player-test', '/login', '/signup', '/watchlist'];
const VIEWER = ['/profile', '/profiles'];
const ADMIN = ['/admin', '/admin/movies', '/admin/videos', '/admin/users', '/super-admin', '/super-admin/roles', '/super-admin/health'];

async function overflow(page) {
  return page.evaluate(() => {
    const vw = document.documentElement.clientWidth;
    const offenders = [];
    if (document.documentElement.scrollWidth > vw + 1) {
      for (const el of document.querySelectorAll('body *')) {
        const r = el.getBoundingClientRect();
        if (r.width === 0 || r.right <= vw + 1) continue;
        // inside a horizontal scroller (content rows, tables) is fine
        let p = el.parentElement;
        let scrolls = false;
        while (p && p !== document.body) {
          const cs = getComputedStyle(p);
          if (/(auto|scroll|hidden)/.test(cs.overflowX)) { scrolls = true; break; }
          p = p.parentElement;
        }
        if (!scrolls) offenders.push(`${el.tagName.toLowerCase()}${el.className && typeof el.className === 'string' ? `.${el.className.split(' ').slice(0, 3).join('.')}` : ''} → ${Math.round(r.right)}px`);
      }
    }
    return { vw, scrollWidth: document.documentElement.scrollWidth, offenders: offenders.slice(0, 5) };
  });
}

async function check(page, url, project) {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(url);
  await page.waitForLoadState('networkidle').catch(() => {});
  await page.waitForTimeout(400);
  const o = await overflow(page);
  await page.screenshot({ path: `e2e/.results/screens/${project}/${url.replace(/[/?=&]+/g, '_') || 'home'}.png`, fullPage: true });
  expect(o.offenders, `${url}: page wider than screen (${o.scrollWidth}px > ${o.vw}px)`).toEqual([]);
  expect(errors, `${url}: page errors`).toEqual([]);
}

test.describe('public pages', () => {
  for (const url of PUBLIC) test(`fits: ${url}`, async ({ page }, info) => check(page, url, info.project.name));
});

test.describe('viewer pages', () => {
  useSession('user');
  for (const url of VIEWER) test(`fits: ${url}`, async ({ page }, info) => check(page, url, info.project.name));
});

test.describe('admin pages', () => {
  useSession('admin');
  for (const url of ADMIN) test(`fits: ${url}`, async ({ page }, info) => check(page, url, info.project.name));
});
