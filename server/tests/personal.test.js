import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { api, auth, makeUser, setup, teardown } from './helpers.js';

let sa;
before(async () => {
  await setup();
  sa = await makeUser({ role: 'superadmin' });
});
after(teardown);

describe('watchlist & reactions', () => {
  test('watchlist is per profile, merges guest lists, hides restricted items', async () => {
    const s = await makeUser();
    await api().post('/api/watchlist').set(auth(s, s.profileId)).send({ contentId: 'sintel' }).expect(201);
    const merged = await api().post('/api/watchlist').set(auth(s, s.profileId)).send({ contentIds: ['sintel', 'charade', 'nope-nope'] });
    assert.equal(merged.body.data.added, 1);
    const list = await api().get('/api/watchlist').set(auth(s, s.profileId));
    assert.deepEqual(list.body.data.ids.sort(), ['charade', 'sintel']);
    const kid = (await api().post('/api/profiles').set(auth(s)).send({ name: 'Kid', type: 'kids', kidsAgeLimit: 7 })).body.data.profile.id;
    await api().post('/api/watchlist').set(auth(s, kid)).send({ contentId: 'night-of-the-living-dead' });
    assert.equal((await api().get('/api/watchlist').set(auth(s, kid))).body.data.items.length, 0);
  });

  test('like / dislike / remove', async () => {
    const s = await makeUser();
    let r = await api().put('/api/titles/sintel/reaction').set(auth(s, s.profileId)).send({ value: 1 });
    assert.equal(r.body.data.mine, 1);
    r = await api().put('/api/titles/sintel/reaction').set(auth(s, s.profileId)).send({ value: -1 });
    assert.equal(r.body.data.mine, -1);
    r = await api().put('/api/titles/sintel/reaction').set(auth(s, s.profileId)).send({ value: 0 });
    assert.equal(r.body.data.mine, 0);
    assert.equal((await api().put('/api/titles/sintel/reaction').set(auth(s, s.profileId)).send({ value: 5 })).status, 400);
  });

  test('watch history: upsert, completion, ownership', async () => {
    const s = await makeUser();
    const body = { profileId: s.profileId, contentId: 'sintel', position: 120, duration: 900 };
    await api().post('/api/watch-history').set(auth(s)).send(body).expect(200);
    const done = await api().post('/api/watch-history').set(auth(s)).send({ ...body, position: 880 });
    assert.equal(done.body.data.item.completed, true);
    const other = await makeUser();
    assert.equal((await api().get(`/api/watch-history?profileId=${s.profileId}`).set(auth(other))).status, 404);
  });

  test('watch history: remove one title (all its episodes) from Continue Watching', async () => {
    const s = await makeUser();
    const save = (b) => api().post('/api/watch-history').set(auth(s)).send({ profileId: s.profileId, position: 60, duration: 600, ...b }).expect(200);
    await save({ contentId: 'superman-1941', season: 1, episode: 1 });
    await save({ contentId: 'superman-1941', season: 1, episode: 2 });
    await save({ contentId: 'sintel' });
    const r = await api().delete(`/api/watch-history?profileId=${s.profileId}&contentId=superman-1941`).set(auth(s)).expect(200);
    assert.match(r.body.message, /^2 entries removed/);
    const left = await api().get(`/api/watch-history?profileId=${s.profileId}`).set(auth(s));
    assert.deepEqual(left.body.data.items.map((i) => i.contentId), ['sintel']);
  });
});

describe('notifications', () => {
  test('publishing creates one notification; kids never see adult titles; delete removes it', async () => {
    const u = await makeUser();
    const kid = (await api().post('/api/profiles').set(auth(u)).send({ name: 'Kid', type: 'kids', kidsAgeLimit: 7 })).body.data.profile.id;
    const fam = await api().post('/api/movies').set(auth(sa)).send({ title: 'Family Film', year: 2025, ageRating: 'U', license: 'CC0', durationMin: 5, status: 'published' });
    const adult = await api().post('/api/movies').set(auth(sa)).send({ title: 'Adult Film', year: 2025, ageRating: 'A', license: 'CC0', durationMin: 5, status: 'published' });
    const mine = (await api().get('/api/notifications').set(auth(u, u.profileId))).body.data;
    assert.ok(mine.items.some((n) => n.title.includes('Family Film')) && mine.items.some((n) => n.title.includes('Adult Film')));
    const kids = (await api().get('/api/notifications').set(auth(u, kid))).body.data;
    assert.ok(!kids.items.some((n) => n.title.includes('Adult Film')));
    await api().put(`/api/movies/${fam.body.data.item._id}`).set(auth(sa)).send({ status: 'draft' });
    await api().put(`/api/movies/${fam.body.data.item._id}`).set(auth(sa)).send({ status: 'published' });
    const again = (await api().get('/api/notifications').set(auth(u, u.profileId))).body.data.items;
    assert.equal(again.filter((n) => n.title.includes('Family Film')).length, 1, 'no duplicate on re-publish');
    await api().delete(`/api/movies/${adult.body.data.item._id}`).set(auth(sa)).expect(200);
    const after = (await api().get('/api/notifications').set(auth(u, u.profileId))).body.data.items;
    assert.ok(!after.some((n) => n.title.includes('Adult Film')), 'notification removed with its title');
    await api().post('/api/notifications/read-all').set(auth(u, u.profileId)).expect(200);
    assert.equal((await api().get('/api/notifications').set(auth(u, u.profileId))).body.data.unread, 0);
  });

  test('notification links must be in-app paths', async () => {
    const BS = String.fromCharCode(92);
    for (const link of ['//evil.com', `/${BS}evil.com`, 'https://evil.com']) {
      assert.equal((await api().post('/api/admin/notifications').set(auth(sa)).send({ title: 't', message: 'm', link })).status, 400, link);
    }
  });
});

describe('ads', () => {
  test('rules: global switch, kids, schedule, guests, frequency cap', async () => {
    const ad = (await api().post('/api/admin/ads').set(auth(sa)).send({ title: 'Pre', type: 'video', placement: 'pre-roll', videoUrl: 'https://cdn.test/ad.mp4', durationSec: 10 })).body.data.item;
    await api().post('/api/admin/ads').set(auth(sa)).send({ title: 'Old', type: 'video', placement: 'pre-roll', videoUrl: 'https://cdn.test/old.mp4', endsAt: '2020-01-01T00:00:00Z' });
    assert.equal((await api().get('/api/ads/serve?placement=pre-roll')).body.data.ad, null, 'off by default');
    await api().put('/api/super/settings').set(auth(sa)).send({ ads: { enabled: true, preRoll: true, maxAdsPerHour: 1, showToGuests: true } });
    for (let i = 0; i < 5; i += 1) assert.equal((await api().get('/api/ads/serve?placement=pre-roll')).body.data.ad.title, 'Pre', 'expired never served');
    const u = await makeUser();
    const kid = (await api().post('/api/profiles').set(auth(u)).send({ name: 'Kid', type: 'kids', kidsAgeLimit: 12 })).body.data.profile.id;
    assert.equal((await api().get('/api/ads/config').set(auth(u, kid))).body.data.enabled, false);
    assert.equal((await api().get('/api/ads/serve?placement=pre-roll').set(auth(u, kid))).body.data.ad, null);
    // cap: one impression per hour
    assert.equal((await api().post(`/api/ads/${ad._id}/event`).set(auth(u, u.profileId)).send({ type: 'impression' })).body.data.counted, true);
    assert.equal((await api().post(`/api/ads/${ad._id}/event`).set(auth(u, u.profileId)).send({ type: 'impression' })).body.data.counted, false);
    assert.equal((await api().get('/api/ads/serve?placement=pre-roll').set(auth(u, u.profileId))).body.data.ad, null);
    assert.equal((await api().post('/api/admin/ads').set(auth(sa)).send({ title: 'x', type: 'video', placement: 'pre-roll', videoUrl: 'https://a.b/c.mp4', clickUrl: 'http://insecure' })).status, 400);
  });
});

describe('signed media URLs', () => {
  test('valid token serves files; tampered / traversal / missing are refused', async () => {
    const { Video } = await import('../models/Video.js');
    const { LOCAL_MEDIA_ROOT } = await import('../services/storage.service.js');
    const key = `test-${Date.now()}`;
    const dir = path.join(LOCAL_MEDIA_ROOT, 'videos', key);
    await fs.mkdir(dir, { recursive: true });
    await fs.writeFile(path.join(dir, 'master.m3u8'), '#EXTM3U\n');
    await Video.create({ key, title: 'T', status: 'ready', prefix: `videos/${key}`, storage: 'local', durationSec: 1 });
    try {
      const pb = await api().get(`/api/playback/${key}`).expect(200);
      const r = await api().get(pb.body.data.hlsUrl).expect(200);
      assert.match(r.headers['content-type'], /mpegurl/);
      const token = pb.body.data.hlsUrl.split('/')[2];
      await api().get(`/media/${token}x/master.m3u8`).expect(403);
      await api().get(`/media/${token}/..%2F..%2F.env`).expect(404);
      await api().get(`/media/${token}/download.mp4`).expect(403); // licence does not allow download
      assert.equal(pb.body.data.downloadUrl, null);
    } finally {
      await fs.rm(dir, { recursive: true, force: true });
    }
  });
});
