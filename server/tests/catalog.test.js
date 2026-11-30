import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { api, auth, makeUser, setup, teardown } from './helpers.js';

before(setup);
after(teardown);

describe('browse', () => {
  test('movies list is paginated and hides unlisted titles', async () => {
    const r = await api().get('/api/movies?limit=5').expect(200);
    assert.equal(r.body.data.items.length, 5);
    assert.equal(r.body.data.total, 22);
    const all = await api().get('/api/movies?limit=100');
    assert.ok(!all.body.data.items.some((t) => t.id === 'player-test'));
  });

  test('category, genre, year and sort filters', async () => {
    const holly = await api().get('/api/movies?category=hollywood&limit=50');
    assert.ok(holly.body.data.items.every((t) => t.industry === 'Hollywood'));
    const horror = await api().get('/api/movies?genre=horror&sort=year-asc');
    assert.deepEqual(horror.body.data.items.map((t) => t.year), [1922, 1968, 2021]);
    const forties = await api().get('/api/movies?year=1940-1949');
    assert.ok(forties.body.data.items.every((t) => t.year >= 1940 && t.year <= 1949));
  });

  test('show detail has seasons and episodes; type mismatch is 404', async () => {
    const r = await api().get('/api/titles/superman-1941').expect(200);
    assert.deepEqual(r.body.data.item.seasons.map((s) => s.episodes.length), [9, 8]);
    await api().get('/api/movies/superman-1941').expect(404);
  });

  test('home, filters, kids and live endpoints respond', async () => {
    const home = await api().get('/api/home').expect(200);
    assert.ok(home.body.data.hero.length > 0 && home.body.data.top10.length === 10);
    const f = await api().get('/api/filters?type=movie').expect(200);
    assert.ok(f.body.data.categories.length >= 15);
    assert.ok((await api().get('/api/kids')).body.data.items.length > 0);
    assert.equal((await api().get('/api/live-channels')).body.data.items.length, 3);
  });
});

describe('parental controls (server-side)', () => {
  test('kids profile only gets titles within its age', async () => {
    const s = await makeUser();
    const kid = (await api().post('/api/profiles').set(auth(s)).send({ name: 'Kid', type: 'kids', kidsAgeLimit: 3 })).body.data.profile.id;
    const r = await api().get('/api/movies?limit=100').set(auth(s, kid));
    assert.ok(r.body.data.items.length > 0 && r.body.data.items.every((t) => t.age === 'U'));
    const blocked = await api().get('/api/titles/night-of-the-living-dead').set(auth(s, kid));
    assert.equal(blocked.status, 403);
    assert.equal(blocked.body.code, 'RESTRICTED');
  });

  test("another user's profile id is ignored", async () => {
    const a = await makeUser();
    const b = await makeUser();
    const kidOfA = (await api().post('/api/profiles').set(auth(a)).send({ name: 'Kid', type: 'kids', kidsAgeLimit: 3 })).body.data.profile.id;
    const r = await api().get('/api/movies?limit=100').set(auth(b, kidOfA));
    assert.equal(r.body.data.total, 22);
  });

  test('?maxAge can lower but never raise the limit', async () => {
    assert.ok((await api().get('/api/movies?maxAge=7&limit=100')).body.data.items.every((t) => ['U', 'U/A 7+'].includes(t.age)));
    assert.equal((await api().get('/api/movies?maxAge=99&limit=100')).body.data.total, 22);
  });
});

describe('search', () => {
  test('word-start matching, people and episodes', async () => {
    const bun = await api().get('/api/search?q=bun');
    assert.equal(bun.body.data.titles[0].id, 'big-buck-bunny');
    const cary = await api().get('/api/search?q=cary grant');
    assert.ok(cary.body.data.people.some((p) => p.name === 'Cary Grant'));
    const ep = await api().get('/api/search?q=arctic');
    assert.ok(ep.body.data.episodes.some((e) => e.title === 'The Arctic Giant'));
  });

  test('regex characters are escaped', async () => {
    await api().get('/api/search?q=%24where(.*)').expect(200);
  });

  test('kids safe search', async () => {
    const s = await makeUser();
    const kid = (await api().post('/api/profiles').set(auth(s)).send({ name: 'Kid', type: 'kids', kidsAgeLimit: 7 })).body.data.profile.id;
    const r = await api().get('/api/search?q=night').set(auth(s, kid));
    assert.ok(!r.body.data.titles.some((t) => t.age === 'A'));
    assert.equal((await api().get('/api/search/popular').set(auth(s, kid))).body.data.items.length, 0);
  });

  test('only committed searches (record=1) are stored', async () => {
    const s = await makeUser();
    await api().get('/api/search?q=sint').set(auth(s, s.profileId));
    await api().get('/api/search?q=sintel&record=1').set(auth(s, s.profileId));
    const h = await api().get('/api/search/history').set(auth(s, s.profileId));
    assert.deepEqual(h.body.data.items, ['sintel']);
  });
});

describe('daily serials', () => {
  test('one new episode per India day, created automatically and only once', async () => {
    const { TVShow, Episode } = await import('../models/content.js');
    const { ensureDailyEpisodes } = await import('../services/dailyEpisodes.service.js');
    const show = await TVShow.create({
      slug: 'daily-test-show', title: 'Daily Test Show', year: 2026, ageRating: 'U', license: 'Test', status: 'published',
      daily: { from: new Date('2026-11-25T00:00:00+05:30'), durationMin: 20, videoKey: 'player-test' },
    });
    const count = () => Episode.countDocuments({ show: show._id });
    const quiet = { log: () => {} };

    await ensureDailyEpisodes({ now: new Date('2026-11-29T10:00:00+05:30'), ...quiet });
    assert.equal(await count(), 5); // 25..29 Nov
    await ensureDailyEpisodes({ now: new Date('2026-11-29T23:59:00+05:30'), ...quiet });
    assert.equal(await count(), 5); // same day: nothing new, no duplicates
    await ensureDailyEpisodes({ now: new Date('2026-11-30T00:01:00+05:30'), ...quiet });
    assert.equal(await count(), 6); // just after midnight IST: episode 6

    const last = await Episode.findOne({ show: show._id }).sort({ number: -1 }).lean();
    assert.equal(last.number, 6);
    assert.equal(last.durationMin, 20);
    assert.equal(last.airDate.toISOString(), '2026-11-29T18:30:00.000Z'); // 30 Nov 00:00 IST
  });
});
