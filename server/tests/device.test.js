'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const express = require('express');

process.env.NODE_ENV = 'test';

const models = require('../models');
const { signAccessToken } = require('../utils/tokens');
const notificationsRoutes = require('../routes/notifications.routes');
const { errorHandler } = require('../middleware/errorHandler');

function startTestServer() {
  const app = express();
  app.use(express.json());
  app.use('/api/v1/notifications', notificationsRoutes);
  app.use(errorHandler);

  return new Promise((resolve) => {
    const server = http.createServer(app);
    server.listen(0, '127.0.0.1', () => {
      resolve({ server, baseUrl: `http://127.0.0.1:${server.address().port}` });
    });
  });
}

test('Device register and logout enforce authentication and ownership', async (t) => {
  const devices = [
    {
      id: 1,
      userId: 101,
      installationId: 'inst-user-101',
      expoPushToken: 'ExponentPushToken[user101token123]',
      platform: 'android',
      isActive: true,
      accountNotificationsEnabled: true,
      allowGeneralNotifications: true,
      async save() {
        return this;
      },
    },
  ];

  const activeSessions = new Map([
    [
      'sid-101',
      { id: 'sid-101', userId: 101, revokedAt: null, expiresAt: new Date(Date.now() + 3600_000) },
    ],
    [
      'sid-202',
      { id: 'sid-202', userId: 202, revokedAt: null, expiresAt: new Date(Date.now() + 3600_000) },
    ],
  ]);

  const users = new Map([
    [101, { id: 101, role: 'user', email: 'u101@example.com', status: 'active' }],
    [202, { id: 202, role: 'user', email: 'u202@example.com', status: 'active' }],
  ]);

  t.mock.method(models.User, 'findByPk', async (id) => users.get(id) || null);
  t.mock.method(models.UserSession, 'findOne', async ({ where }) => {
    const sess = activeSessions.get(where.id);
    if (!sess) return null;
    if (where.userId && sess.userId !== where.userId) return null;
    return sess;
  });

  t.mock.method(models.Device, 'findOne', async ({ where }) => {
    return (
      devices.find(
        (d) =>
          (where.installationId && d.installationId === where.installationId) ||
          (where.expoPushToken && d.expoPushToken === where.expoPushToken)
      ) || null
    );
  });

  t.mock.method(models.Device, 'create', async (data) => {
    const rec = {
      ...data,
      id: devices.length + 1,
      async save() {
        return this;
      },
    };
    devices.push(rec);
    return rec;
  });

  const tokenUser101 = signAccessToken({ id: 101, role: 'user', email: 'u101@example.com', sid: 'sid-101' });
  const tokenUser202 = signAccessToken({ id: 202, role: 'user', email: 'u202@example.com', sid: 'sid-202' });

  const { server, baseUrl } = await startTestServer();
  try {
    // 1. Unauthenticated /devices/logout is rejected (401)
    const anonLogout = await fetch(`${baseUrl}/api/v1/notifications/devices/logout`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ installationId: 'inst-user-101' }),
    });
    assert.equal(anonLogout.status, 401);

    // 2. Unauthenticated /devices/register cannot hijack a device bound to User 101 (403)
    const anonHijack = await fetch(`${baseUrl}/api/v1/notifications/devices/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        installationId: 'inst-user-101',
        expoPushToken: 'ExponentPushToken[user101token123]',
        platform: 'android',
      }),
    });
    assert.equal(anonHijack.status, 403);

    // 3. User 202 spoofing User 101's installationId with User 202's token is rejected (403)
    const crossUserHijack = await fetch(`${baseUrl}/api/v1/notifications/devices/register`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tokenUser202}`,
      },
      body: JSON.stringify({
        installationId: 'inst-user-101',
        expoPushToken: 'ExponentPushToken[attacker999]',
        platform: 'ios',
      }),
    });
    assert.equal(crossUserHijack.status, 403);

    // 4. User 202 attempting to unlink User 101's device is rejected (403 IDOR prevention)
    const idorLogout = await fetch(`${baseUrl}/api/v1/notifications/devices/logout`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tokenUser202}`,
      },
      body: JSON.stringify({ installationId: 'inst-user-101' }),
    });
    assert.equal(idorLogout.status, 403);
    assert.equal(devices[0].userId, 101);

    // 5. User 101 cleanly unlinks their own device (200)
    const ownerLogout = await fetch(`${baseUrl}/api/v1/notifications/devices/logout`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tokenUser101}`,
      },
      body: JSON.stringify({ installationId: 'inst-user-101' }),
    });
    assert.equal(ownerLogout.status, 200);
    assert.equal(devices[0].userId, null);
    assert.equal(devices[0].accountNotificationsEnabled, false);
  } finally {
    await new Promise((r) => server.close(r));
  }
});
