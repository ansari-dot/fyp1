import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ApiHttpError, createApiClient, TOKEN_STORAGE_KEYS } from '../apiCore.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function createMemoryStorage(initial = {}) {
  const data = new Map(Object.entries(initial));
  return {
    data,
    async getItem(key) {
      return data.get(key) ?? null;
    },
    async setItem(key, value) {
      data.set(key, value);
    },
    async deleteItem(key) {
      data.delete(key);
    },
  };
}

test('Concurrent 401 responses share a single /auth/refresh flight and replay with fresh token', async () => {
  const storage = createMemoryStorage({
    [TOKEN_STORAGE_KEYS.ACCESS_TOKEN]: 'expired-access-token',
    [TOKEN_STORAGE_KEYS.REFRESH_TOKEN]: 'valid-refresh-token-1',
  });

  let refreshCallCount = 0;

  const mockFetch = async (input, init) => {
    const url = String(input);
    const headers = init?.headers || {};

    if (url.endsWith('/auth/refresh')) {
      refreshCallCount++;
      await new Promise((r) => setTimeout(r, 20));
      return new Response(
        JSON.stringify({
          success: true,
          data: {
            accessToken: 'fresh-access-token',
            refreshToken: 'valid-refresh-token-2',
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }

    if (headers.Authorization === 'Bearer expired-access-token') {
      return new Response(JSON.stringify({ success: false, message: 'Token expired' }), { status: 401 });
    }
    if (headers.Authorization === 'Bearer fresh-access-token') {
      return new Response(JSON.stringify({ success: true, data: { ok: url } }), { status: 200 });
    }
    return new Response(JSON.stringify({ success: false, message: 'Unexpected token' }), { status: 401 });
  };

  const client = createApiClient({
    baseUrl: 'http://localhost:4000/api/v1',
    storage,
    fetchImpl: mockFetch,
  });

  const [r1, r2, r3] = await Promise.all([
    client.get('/items/1'),
    client.get('/items/2'),
    client.get('/items/3'),
  ]);

  assert.equal(refreshCallCount, 1, 'Expected single-flight refresh lock across 3 concurrent 401s');
  assert.deepEqual(r1, { ok: 'http://localhost:4000/api/v1/items/1' });
  assert.deepEqual(r2, { ok: 'http://localhost:4000/api/v1/items/2' });
  assert.deepEqual(r3, { ok: 'http://localhost:4000/api/v1/items/3' });
  assert.equal(storage.data.get(TOKEN_STORAGE_KEYS.ACCESS_TOKEN), 'fresh-access-token');
  assert.equal(storage.data.get(TOKEN_STORAGE_KEYS.REFRESH_TOKEN), 'valid-refresh-token-2');
});

test('Retry loop guard stops after 1 retry, clears tokens, and invokes onUnauthorized', async () => {
  const storage = createMemoryStorage({
    [TOKEN_STORAGE_KEYS.ACCESS_TOKEN]: 'token-1',
    [TOKEN_STORAGE_KEYS.REFRESH_TOKEN]: 'refresh-1',
  });

  let refreshCount = 0;
  let resourceCallCount = 0;
  let unauthorizedReason = null;
  let purged = false;

  const mockFetch = async (input) => {
    const url = String(input);
    if (url.endsWith('/auth/refresh')) {
      refreshCount++;
      return new Response(
        JSON.stringify({ success: true, data: { accessToken: 'token-2', refreshToken: 'refresh-2' } }),
        { status: 200 }
      );
    }
    resourceCallCount++;
    return new Response(JSON.stringify({ success: false, message: 'Still revoked' }), { status: 401 });
  };

  const client = createApiClient({
    baseUrl: 'http://localhost:4000/api/v1',
    storage,
    fetchImpl: mockFetch,
    onLegacyPurge: async () => {
      purged = true;
    },
  });
  client.setUnauthorizedHandler((reason) => {
    unauthorizedReason = reason;
  });

  await assert.rejects(
    () => client.get('/auth/me'),
    (err) => err instanceof ApiHttpError && err.status === 401 && err.message === 'Still revoked'
  );

  assert.equal(refreshCount, 1);
  assert.equal(resourceCallCount, 2, 'Must attempt original + at most 1 retry');
  assert.equal(unauthorizedReason, 'unauthorized_after_refresh');
  assert.equal(storage.data.size, 0, 'Tokens must be cleared on terminal 401');
  assert.equal(purged, true);
});

test('auth.service.ts and apiClient.ts never write access or refresh tokens to AsyncStorage', () => {
  const apiClientSrc = fs.readFileSync(path.resolve(__dirname, '../apiClient.ts'), 'utf8');
  const authServiceSrc = fs.readFileSync(
    path.resolve(__dirname, '../../../features/auth/services/auth.service.ts'),
    'utf8'
  );

  assert.equal(apiClientSrc.includes('SecureStore.setItemAsync'), true);
  assert.equal(apiClientSrc.includes('AsyncStorage.setItem'), false);
  assert.equal(authServiceSrc.includes('ACCESS_TOKEN'), false);
  assert.equal(authServiceSrc.includes('REFRESH_TOKEN'), false);
});
