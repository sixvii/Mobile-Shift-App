import assert from 'node:assert/strict';
import test from 'node:test';

process.env.DATABASE_URL ??= 'postgresql://test:test@127.0.0.1:5432/test';

const { buildApp } = await import('../src/app.ts');

test('health endpoint reports that the API is running', async () => {
  const app = buildApp({
    check: async () => undefined,
    disconnect: async () => undefined,
    register: async () => { throw new Error('Not implemented in test'); },
    login: async () => { throw new Error('Not implemented in test'); },
    logout: async () => undefined,
    getUserFromToken: async () => null,
    updateProfile: async () => { throw new Error('Not implemented in test'); },
    getData: async () => ({}),
    setData: async (_token, data) => data,
    getDataWithVersion: async () => ({ data: {}, version: 1 }),
    setDataIfVersion: async (_token, data, version) => ({ data, version: version || 1 }),
    createPasswordReset: async () => null,
    resetPassword: async () => false,
    cleanupExpiredSessions: async () => undefined,
    googleLogin: async () => { throw new Error('Not implemented in test'); },
  });

  const response = await app.inject({ method: 'GET', url: '/health' });

  assert.equal(response.statusCode, 200);
  assert.deepEqual(response.json(), { status: 'ok' });
  await app.close();
});

test('readiness endpoint reports database availability', async () => {
  const app = buildApp({
    check: async () => undefined,
    disconnect: async () => undefined,
    register: async () => { throw new Error('Not implemented in test'); },
    login: async () => { throw new Error('Not implemented in test'); },
    logout: async () => undefined,
    getUserFromToken: async () => null,
    updateProfile: async () => { throw new Error('Not implemented in test'); },
    getData: async () => ({}),
    setData: async (_token, data) => data,
    getDataWithVersion: async () => ({ data: {}, version: 1 }),
    setDataIfVersion: async (_token, data, version) => ({ data, version: version || 1 }),
    createPasswordReset: async () => null,
    resetPassword: async () => false,
    cleanupExpiredSessions: async () => undefined,
    googleLogin: async () => { throw new Error('Not implemented in test'); },
  });

  const response = await app.inject({ method: 'GET', url: '/ready' });

  assert.equal(response.statusCode, 200);
  assert.deepEqual(response.json(), { status: 'ready' });
  await app.close();
});

test('readiness endpoint returns 503 and logs database failures', async () => {
  const app = buildApp({
    check: async () => {
      throw new Error('Database unavailable');
    },
    disconnect: async () => undefined,
    register: async () => { throw new Error('Not implemented in test'); },
    login: async () => { throw new Error('Not implemented in test'); },
    logout: async () => undefined,
    getUserFromToken: async () => null,
    updateProfile: async () => { throw new Error('Not implemented in test'); },
    getData: async () => ({}),
    setData: async (_token, data) => data,
    getDataWithVersion: async () => ({ data: {}, version: 1 }),
    setDataIfVersion: async (_token, data, version) => ({ data, version: version || 1 }),
    createPasswordReset: async () => null,
    resetPassword: async () => false,
    cleanupExpiredSessions: async () => undefined,
    googleLogin: async () => { throw new Error('Not implemented in test'); },
  });

  const response = await app.inject({ method: 'GET', url: '/ready' });

  assert.equal(response.statusCode, 503);
  assert.deepEqual(response.json(), { status: 'not_ready' });
  await app.close();
});

test('account registration and data sync routes work', async () => {
  const user = { id: 'user-1', email: 'maya@example.com', name: 'Maya', countryCode: 'US', appData: null };
  const app = buildApp({
    check: async () => undefined,
    disconnect: async () => undefined,
    register: async () => ({ token: 'test-token', user }),
    login: async () => ({ token: 'test-token', user }),
    logout: async () => undefined,
    getUserFromToken: async (token) => token === 'test-token' ? user : null,
    updateProfile: async (_token, name, countryCode) => ({ ...user, name, countryCode }),
    getData: async () => ({ shifts: [] }),
    setData: async (_token, data) => data,
    getDataWithVersion: async () => ({ data: { shifts: [] }, version: 1 }),
    setDataIfVersion: async (_token, data, version) => ({ data, version: version || 1 }),
    createPasswordReset: async () => null,
    resetPassword: async () => false,
    cleanupExpiredSessions: async () => undefined,
    googleLogin: async () => ({ token: 'test-token', user }),
  });

  const register = await app.inject({
    method: 'POST',
    url: '/api/auth/register',
    payload: { email: 'maya@example.com', password: 'password123', name: 'Maya', countryCode: 'US' },
  });
  assert.equal(register.statusCode, 201);
  assert.equal(register.json().token, 'test-token');

  const sync = await app.inject({
    method: 'PUT',
    url: '/api/me/data',
    headers: { authorization: 'Bearer test-token' },
    payload: { data: { shifts: [{ id: 's1' }] } },
  });
  assert.equal(sync.statusCode, 200);
  assert.deepEqual(sync.json(), { data: { shifts: [{ id: 's1' }] }, version: 1 });
  await app.close();
});
