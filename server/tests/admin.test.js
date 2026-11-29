import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { api, auth, login, makeUser, setup, teardown } from './helpers.js';

let sa;
before(async () => {
  await setup();
  sa = await makeUser({ role: 'superadmin' });
});
after(teardown);

describe('RBAC', () => {
  test('normal users cannot reach admin or super admin APIs', async () => {
    const u = await makeUser();
    assert.equal((await api().get('/api/admin/stats').set(auth(u))).status, 403);
    assert.equal((await api().get('/api/super/roles').set(auth(u))).status, 403);
    assert.equal((await api().post('/api/movies').set(auth(u)).send({ title: 'X', year: 2020, ageRating: 'U', license: 'CC0', durationMin: 5 })).status, 403);
  });

  test('a Content Manager only reaches its modules', async () => {
    const roles = (await api().get('/api/super/roles').set(auth(sa))).body.data.items;
    const cm = roles.find((r) => r.name === 'Content Manager');
    const created = await api().post('/api/super/admins').set(auth(sa)).send({ email: 'cm@test.dev', name: 'Content M', roleId: cm._id });
    assert.equal(created.status, 201);
    const ed = await login('cm@test.dev', created.body.data.tempPassword);
    assert.ok(ed.user.permissions.includes('content:manage') && !ed.user.permissions.includes('users:manage'));
    assert.equal((await api().get('/api/admin/stats').set(auth(ed))).status, 200);
    assert.equal((await api().get('/api/admin/users').set(auth(ed))).status, 403);
    assert.equal((await api().get('/api/admin/ads').set(auth(ed))).status, 403);
  });

  test('admin cannot change roles through the user-edit API', async () => {
    const u = await makeUser();
    const r = await api().patch(`/api/admin/users/${u.user.id}`).set(auth(sa)).send({ role: 'superadmin' });
    assert.equal(r.status, 400);
  });

  test('nobody can block the Super Admin', async () => {
    assert.ok((await api().post(`/api/admin/users/${sa.user.id}/block`).set(auth(sa))).status >= 400);
  });
});

describe('content management & approval', () => {
  test('create draft → episodes → publish → public', async () => {
    const show = await api().post('/api/web-series').set(auth(sa)).send({ title: 'Test Show', year: 2025, ageRating: 'U/A 13+', license: 'CC BY 4.0', genres: ['Drama'], languages: ['Hindi'] });
    assert.equal(show.status, 201);
    assert.equal(show.body.data.item.status, 'draft');
    assert.equal((await api().get('/api/web-series')).body.data.total, 0, 'draft is hidden');
    const season = await api().post('/api/web-series/test-show/seasons').set(auth(sa)).send({ number: 1, year: 2025 });
    await api().post(`/api/seasons/${season.body.data.season.id}/episodes`).set(auth(sa)).send({ number: 1, title: 'Pilot', durationMin: 30 }).expect(201);
    await api().put('/api/web-series/test-show').set(auth(sa)).send({ status: 'published' }).expect(200);
    const list = await api().get('/api/web-series?category=hindi-web-series');
    assert.equal(list.body.data.items[0].episodesCount, 1);
  });

  test('unknown genre and unsafe image URL are rejected', async () => {
    assert.equal((await api().put('/api/web-series/test-show').set(auth(sa)).send({ genres: ['Nonsense'] })).status, 400);
    assert.equal((await api().put('/api/web-series/test-show').set(auth(sa)).send({ image: 'javascript:alert(1)' })).status, 400);
  });

  test('admin without content:publish → pending → approved', async () => {
    const ed = await login('cm@test.dev', (await (async () => {
      // reset the Content Manager's password so this test does not depend on the previous one
      const { User } = await import('../models/User.js');
      const u = await User.findOne({ email: 'cm@test.dev' });
      u.password = 'cmpass123';
      await u.save();
      return 'cmpass123';
    })()));
    const m = await api().post('/api/movies').set(auth(ed)).send({ title: 'Pending Movie', year: 2024, ageRating: 'U', license: 'CC0', durationMin: 5, status: 'published' });
    assert.equal(m.body.data.item.status, 'pending');
    assert.equal((await api().get('/api/admin/approvals').set(auth(ed))).status, 403);
    const id = m.body.data.item._id;
    await api().post(`/api/admin/approvals/movie/${id}/approve`).set(auth(sa)).send({}).expect(200);
    await api().get('/api/titles/pending-movie').expect(200);
    // submitter is notified
    const n = await api().get('/api/notifications').set(auth(ed));
    assert.ok(n.body.data.items.some((x) => x.title.includes('is now published')));
  });

  test('every admin write is in the audit log without passwords', async () => {
    const r = await api().get('/api/super/audit?limit=200').set(auth(sa));
    const actions = new Set(r.body.data.items.map((a) => a.action));
    for (const a of ['content.web-series.create', 'admin.approvals.approve', 'super.admins.create', 'auth.admin_login']) assert.ok(actions.has(a), a);
    assert.ok(!JSON.stringify(r.body).includes('cmpass123'));
  });
});

describe('settings', () => {
  test('maintenance mode blocks visitors but not admins', async () => {
    await api().put('/api/super/settings').set(auth(sa)).send({ site: { maintenanceMode: true } }).expect(200);
    const r = await api().get('/api/movies');
    assert.equal(r.status, 503);
    assert.equal(r.body.code, 'MAINTENANCE');
    await api().get('/api/movies').set(auth(sa)).expect(200);
    await api().get('/api/health').expect(200);
    await api().put('/api/super/settings').set(auth(sa)).send({ site: { maintenanceMode: false } }).expect(200);
  });

  test('signups can be closed', async () => {
    await api().put('/api/super/settings').set(auth(sa)).send({ site: { allowSignups: false } });
    assert.equal((await api().post('/api/auth/register').send({ name: 'No Pe', email: 'nope@test.dev', password: 'abc12345' })).status, 403);
    await api().put('/api/super/settings').set(auth(sa)).send({ site: { allowSignups: true } });
  });

  test('unknown settings keys and unsafe links are rejected', async () => {
    assert.equal((await api().put('/api/super/settings').set(auth(sa)).send({ hacker: true })).status, 400);
    assert.equal((await api().put('/api/super/settings').set(auth(sa)).send({ site: { announcementLink: '//evil.com' } })).status, 400);
  });
});

describe('backups', () => {
  test('backup excludes sessions and download needs auth + valid name', async () => {
    const b = await api().post('/api/super/backups').set(auth(sa)).expect(201);
    assert.equal(b.body.data.collections.sessions, undefined);
    assert.ok(b.body.data.collections.users >= 1);
    await api().get(`/api/super/backups/${b.body.data.name}/download`).expect(401);
    await api().get(`/api/super/backups/${b.body.data.name}/download`).set(auth(sa)).expect(200);
    assert.equal((await api().get('/api/super/backups/..%2F..%2F.env/download').set(auth(sa))).status, 400);
    await api().delete(`/api/super/backups/${b.body.data.name}`).set(auth(sa)).expect(200);
  });
});

after(async () => {
  // nothing on disk to clean except backups (deleted above); DB is in-memory
  if (mongoose.connection.readyState === 1) await mongoose.connection.db.dropDatabase();
});
