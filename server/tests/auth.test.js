import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { api, login, makeUser, setup, teardown } from './helpers.js';

const XHR = { 'X-Requested-With': 'XMLHttpRequest' };

before(setup);
after(teardown);

describe('registration & login', () => {
  test('register creates an account with a default profile and a verify link', async () => {
    const r = await api().post('/api/auth/register').send({ name: 'Asha Rao', email: 'asha@test.dev', password: 'secret123' });
    assert.equal(r.status, 201);
    assert.equal(r.body.data.user.role, 'user');
    assert.equal(r.body.data.user.isEmailVerified, false);
    assert.equal(r.body.data.profiles.length, 1);
    assert.match(r.body.data.devLink, /verify-email\?token=/);
    assert.ok(!JSON.stringify(r.body).includes('password'), 'never returns the password hash');
  });

  test('duplicate email → 409', async () => {
    const r = await api().post('/api/auth/register').send({ name: 'Asha Rao', email: 'ASHA@test.dev', password: 'secret123' });
    assert.equal(r.status, 409);
  });

  test('weak password → 400 with field errors', async () => {
    const r = await api().post('/api/auth/register').send({ name: 'A B', email: 'weak@test.dev', password: 'short' });
    assert.equal(r.status, 400);
    assert.ok(r.body.details.password.length >= 1);
  });

  test('NoSQL operator in login body is rejected', async () => {
    const r = await api().post('/api/auth/login').send({ email: { $gt: '' }, password: 'x' });
    assert.equal(r.status, 400);
  });

  test('wrong password → 401', async () => {
    const r = await api().post('/api/auth/login').send({ email: 'asha@test.dev', password: 'nope12345' });
    assert.equal(r.status, 401);
    assert.equal(r.body.code, 'BAD_CREDENTIALS');
  });

  test('email verification link works once', async () => {
    const reg = await api().post('/api/auth/register').send({ name: 'Ver Ify', email: 'verify@test.dev', password: 'secret123' });
    const token = new URL(reg.body.data.devLink).searchParams.get('token');
    assert.equal((await api().post('/api/auth/verify-email').send({ token })).status, 200);
    assert.equal((await api().post('/api/auth/verify-email').send({ token })).status, 400);
  });
});

describe('sessions', () => {
  test('/me needs a token', async () => {
    const r = await api().get('/api/auth/me');
    assert.equal(r.status, 401);
    assert.equal(r.body.code, 'NO_TOKEN');
  });

  const cookieOf = (r) => r.headers['set-cookie']?.find((c) => c.startsWith('stv_rt='))?.split(';')[0];

  test('two tabs refreshing at the same moment both stay logged in (30 s grace)', async () => {
    const s = await makeUser();
    const [a, b] = await Promise.all([
      api().post('/api/auth/refresh').set(XHR).set('Cookie', s.cookie),
      api().post('/api/auth/refresh').set(XHR).set('Cookie', s.cookie),
    ]);
    assert.deepEqual([a.status, b.status], [200, 200]);
    assert.notEqual(cookieOf(a), s.cookie);
  });

  test('an old token reused after the grace window revokes the whole chain', async () => {
    const s = await makeUser();
    const r1 = await api().post('/api/auth/refresh').set(XHR).set('Cookie', s.cookie);
    const { Session } = await import('../models/Session.js');
    await Session.updateMany({ user: s.user.id, rotatedAt: { $ne: null } }, { rotatedAt: new Date(Date.now() - 60_000) });
    const reused = await api().post('/api/auth/refresh').set(XHR).set('Cookie', s.cookie);
    assert.equal(reused.status, 401);
    assert.equal(reused.body.code, 'REFRESH_REUSED');
    // the legitimate newer token is revoked too (attacker and victim both have to log in again)
    assert.equal((await api().post('/api/auth/refresh').set(XHR).set('Cookie', cookieOf(r1))).status, 401);
  });

  test('after logout the old cookie never works again', async () => {
    const s = await makeUser();
    await api().post('/api/auth/logout').set(XHR).set('Cookie', s.cookie).expect(200);
    assert.equal((await api().post('/api/auth/refresh').set(XHR).set('Cookie', s.cookie)).status, 401);
  });

  test('refresh / logout require X-Requested-With (CSRF guard)', async () => {
    const s = await makeUser();
    assert.equal((await api().post('/api/auth/refresh').set('Cookie', s.cookie)).status, 403);
    assert.equal((await api().post('/api/auth/logout').set('Cookie', s.cookie)).status, 403);
    assert.equal((await api().post('/api/auth/logout').set(XHR).set('Cookie', s.cookie)).status, 200);
  });

  test('logout-all invalidates existing access tokens', async () => {
    const s = await makeUser();
    assert.equal((await api().post('/api/auth/logout-all').set('Authorization', `Bearer ${s.token}`)).status, 200);
    const me = await api().get('/api/auth/me').set('Authorization', `Bearer ${s.token}`);
    assert.equal(me.body.code, 'INVALID_TOKEN');
  });
});

describe('password reset & lockout', () => {
  test('forgot-password answers the same for unknown emails', async () => {
    const a = await api().post('/api/auth/forgot-password').send({ email: 'asha@test.dev' });
    const b = await api().post('/api/auth/forgot-password').send({ email: 'nobody@test.dev' });
    assert.equal(a.body.message, b.body.message);
  });

  test('reset changes the password and logs out old tokens', async () => {
    const s = await makeUser({ email: 'reset@test.dev' });
    const f = await api().post('/api/auth/forgot-password').send({ email: 'reset@test.dev' });
    const token = new URL(f.body.devLink).searchParams.get('token');
    assert.equal((await api().post('/api/auth/reset-password').send({ token, password: 'newpass123' })).status, 200);
    assert.equal((await api().get('/api/auth/me').set('Authorization', `Bearer ${s.token}`)).body.code, 'INVALID_TOKEN');
    await login('reset@test.dev', 'newpass123');
  });

  test('8 wrong passwords lock the account for 15 minutes', async () => {
    await makeUser({ email: 'lock@test.dev', password: 'right1234' });
    for (let i = 0; i < 8; i += 1) await api().post('/api/auth/login').send({ email: 'lock@test.dev', password: 'wrong9999' });
    const r = await api().post('/api/auth/login').send({ email: 'lock@test.dev', password: 'right1234' });
    assert.equal(r.status, 429);
  });

  test('blocked user is logged out and cannot log in', async () => {
    const admin = await makeUser({ role: 'superadmin' });
    const u = await makeUser({ email: 'block@test.dev' });
    await api().post(`/api/admin/users/${u.user.id}/block`).set('Authorization', `Bearer ${admin.token}`).expect(200);
    assert.equal((await api().get('/api/auth/me').set('Authorization', `Bearer ${u.token}`)).body.code, 'INVALID_TOKEN');
    assert.equal((await api().post('/api/auth/login').send({ email: 'block@test.dev', password: 'pass12345' })).status, 403);
  });
});
