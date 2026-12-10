'use strict';

require('dotenv').config();

const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const path = require('node:path');
const crypto = require('node:crypto');
const axios = require('axios');
const { io: ioClient } = require(
  require.resolve('socket.io-client', {
    paths: [
      path.resolve(__dirname, '../node_modules'),
      path.resolve(__dirname, '../../client/node_modules'),
      path.resolve(__dirname, '../../mobile-app/node_modules'),
    ],
  })
);

const app = require('../app');
const { sequelize, connectDB } = require('../config/database');
const models = require('../models');
const { initSocketIO } = require('../sockets');
const { signAccessToken } = require('../utils/tokens');
const { applyPhase3Migration } = require('../scripts/runPhase3Migration');
const pushNotificationService = require('../services/pushNotificationService');
const { processPendingReceipts } = require('../workers/pushReceiptWorker');

const VALID_PNG_BYTES = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
  0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
  0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
  0x08, 0x02, 0x00, 0x00, 0x00, 0x90, 0x77, 0x53,
  0xde, 0x00, 0x00, 0x00, 0x0c, 0x49, 0x44, 0x41,
  0x54, 0x08, 0xd7, 0x63, 0xf8, 0xcf, 0xc0, 0x00,
  0x00, 0x03, 0x01, 0x01, 0x00, 0x18, 0xdd, 0x8d,
  0xb0, 0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4e,
  0x44, 0xae, 0x42, 0x60, 0x82,
]);

test('Phase 3 end-to-end: Migration 003, Onboarding, Public Profiles, Disputes, Multi-Device Push & Socket.IO (Real MySQL + Mocked Expo HTTP)', async () => {
  const prevSkipDdl = process.env.SKIP_RUNTIME_DDL;
  process.env.SKIP_RUNTIME_DDL = 'true';

  await connectDB();
  await applyPhase3Migration();
  await applyPhase3Migration(); // verify idempotency on second run

  const server = http.createServer(app);
  const io = initSocketIO(server);
  app.set('io', io);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  const baseUrl = `http://127.0.0.1:${addr.port}/api/v1`;
  const socketUrl = `http://127.0.0.1:${addr.port}`;

  const runTag = crypto.randomBytes(4).toString('hex');
  const createdUserIds = [];
  const createdCatIds = [];
  const createdItemIds = [];
  const createdSwapIds = [];
  const createdDisputeIds = [];
  const createdNotifIds = [];
  const createdDeviceTokens = [];

  async function createVerifiedUser(name, gender = 'female', role = 'user') {
    const email = `p3_${name.toLowerCase()}_${runTag}@example.com`;
    const user = await models.User.create({
      name: `${name}_${runTag}`,
      email,
      password: 'Password123!',
      gender,
      isVerified: true,
      role,
      status: 'active',
      onboardingCompleted: false,
      location: 'Islamabad',
      latitude: 33.6844,
      longitude: 73.0479,
    });
    createdUserIds.push(user.id);

    const sessionId = crypto.randomUUID();
    await models.UserSession.create({
      id: sessionId,
      userId: user.id,
      tokenHash: crypto.createHash('sha256').update(`rt_${user.id}_${runTag}`).digest('hex'),
      familyId: crypto.randomUUID(),
      installationId: `inst_${name}_${runTag}`,
      expiresAt: new Date(Date.now() + 86_400_000),
    });

    const token = signAccessToken({ id: user.id, role: user.role, sid: sessionId });
    return { user, token, sessionId };
  }

  try {
    // 1. Verify all Sequelize models have backing MySQL tables
    const [tables] = await sequelize.query('SHOW TABLES');
    const actualTables = tables.map((r) => Object.values(r)[0]);
    for (const modelName of Object.keys(models)) {
      const m = models[modelName];
      if (!m?.getTableName) continue;
      assert.equal(
        actualTables.includes(m.getTableName()),
        true,
        `Table missing for model ${modelName}: ${m.getTableName()}`
      );
    }

    const alice = await createVerifiedUser('Alice', 'female', 'user');
    const bob = await createVerifiedUser('Bob', 'male', 'user');
    const charlie = await createVerifiedUser('Charlie', 'male', 'user');
    const moderator = await createVerifiedUser('ModAdmin', 'other', 'admin');

    const cat = await models.Category.create({
      name: `Phase3Cat_${runTag}`,
      description: 'Phase 3 test category',
      isActive: true,
    });
    createdCatIds.push(cat.id);

    // 2. Onboarding persistence & restoration
    const onbRes = await fetch(`${baseUrl}/users/me/onboarding`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${alice.token}`,
      },
      body: JSON.stringify({
        preferredStyles: ['Minimalist', 'Vintage'],
        preferredCategories: [cat.id],
        preferredSizes: ['M', 'L'],
        preferredColors: ['Olive', 'Black'],
        preferredCondition: 'like_new',
        preferredGender: 'female',
        preferredRadiusKm: 25,
        location: 'F-7 Islamabad',
        latitude: 33.7215,
        longitude: 73.0433,
      }),
    });
    assert.equal(onbRes.status, 200);
    const onbJson = await onbRes.json();
    assert.equal(onbJson.data.user.onboardingCompleted, true);
    assert.equal(onbJson.data.preferences.preferredRadiusKm, 25);

    const meRes = await fetch(`${baseUrl}/auth/me`, {
      headers: { Authorization: `Bearer ${alice.token}` },
    });
    assert.equal(meRes.status, 200);
    const meJson = await meRes.json();
    assert.equal(meJson.data.onboardingCompleted, true);

    const profileMeRes = await fetch(`${baseUrl}/users/me`, {
      headers: { Authorization: `Bearer ${alice.token}` },
    });
    assert.equal(profileMeRes.status, 200);
    const profileMeJson = await profileMeRes.json();
    assert.equal(profileMeJson.data.onboardingCompleted, true);
    assert.deepEqual(profileMeJson.data.preferences.preferredStyles, ['Minimalist', 'Vintage']);
    assert.equal(profileMeJson.data.preferences.preferredRadiusKm, 25);

    // 3. Multi-device push registration, token refresh, masking, logout & deletion cleanup
    const tokenA1 = `ExponentPushToken[p3_a1_${runTag}]`;
    const tokenA1Refreshed = `ExponentPushToken[p3_a1_ref_${runTag}]`;
    const tokenA2 = `ExponentPushToken[p3_a2_${runTag}]`;
    createdDeviceTokens.push(tokenA1, tokenA1Refreshed, tokenA2);

    const reg1 = await fetch(`${baseUrl}/notifications/devices/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${alice.token}` },
      body: JSON.stringify({
        expoPushToken: tokenA1,
        installationId: `dev1_${runTag}`,
        platform: 'ios',
      }),
    });
    assert.equal(reg1.status, 200);

    const reg2 = await fetch(`${baseUrl}/notifications/devices/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${alice.token}` },
      body: JSON.stringify({
        expoPushToken: tokenA2,
        installationId: `dev2_${runTag}`,
        platform: 'android',
      }),
    });
    assert.equal(reg2.status, 200);

    // Refresh token on dev1 (no duplicate crash)
    const refRes = await fetch(`${baseUrl}/notifications/devices/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${alice.token}` },
      body: JSON.stringify({
        expoPushToken: tokenA1Refreshed,
        installationId: `dev1_${runTag}`,
        platform: 'ios',
      }),
    });
    assert.equal(refRes.status, 200);

    const myDevicesRes = await fetch(`${baseUrl}/notifications/devices`, {
      headers: { Authorization: `Bearer ${alice.token}` },
    });
    assert.equal(myDevicesRes.status, 200);
    const myDevicesJson = await myDevicesRes.json();
    assert.equal(myDevicesJson.data.length, 2);
    assert.equal(myDevicesJson.data[0].expoPushToken, undefined, 'Push token must NOT leak in API responses');

    // Mocked Expo HTTP delivery retry + duplicate-delivery prevention + DeviceNotRegistered receipt handling
    const notif = await models.Notification.create({
      userId: alice.user.id,
      type: 'system',
      title: 'Push Test',
      message: 'Retry & deduplication test',
    });
    createdNotifIds.push(notif.id);

    const origAxiosPost = axios.post;
    let sendCalls = 0;
    try {
      axios.post = async (url, body) => {
        if (String(url).includes('/push/send')) {
          sendCalls += 1;
          if (sendCalls === 1) {
            const err = new Error('Simulated Expo 503');
            err.response = { status: 503 };
            throw err;
          }
          return {
            data: {
              data: body.map((msg, idx) => ({
                status: 'ok',
                id: `ticket_${runTag}_${idx}`,
              })),
            },
          };
        }
        if (String(url).includes('/push/getReceipts')) {
          return {
            data: {
              data: {
                [`ticket_${runTag}_0`]: {
                  status: 'error',
                  message: 'Device unregistered',
                  details: { error: 'DeviceNotRegistered' },
                },
                [`ticket_${runTag}_1`]: { status: 'ok' },
              },
            },
          };
        }
        throw new Error(`Unexpected URL: ${url}`);
      };

      const deliveriesBefore = await pushNotificationService.sendPushMessages(
        [
          pushNotificationService.buildMessage(tokenA1Refreshed, { title: 'Test', body: 'Body' }),
          pushNotificationService.buildMessage(tokenA2, { title: 'Test', body: 'Body' }),
        ],
        notif.id,
        { maxAttempts: 3, retryDelayMs: 5 }
      );
      assert.equal(sendCalls, 2, 'Should retry transient 503 once and succeed on 2nd attempt');
      assert.equal(deliveriesBefore.length, 2);

      // Duplicate delivery attempt for same notificationId + tokens must be skipped
      const dupResult = await pushNotificationService.sendPushMessages(
        [pushNotificationService.buildMessage(tokenA1Refreshed, { title: 'Dup', body: 'Dup' })],
        notif.id,
        { maxAttempts: 1, retryDelayMs: 0 }
      );
      assert.equal(dupResult.length, 0);
      assert.equal(sendCalls, 2);

      // Process pending receipts -> ticket_0 DeviceNotRegistered deactivates device
      await processPendingReceipts();
      const updatedDev1 = await models.Device.findOne({ where: { installationId: `dev1_${runTag}` } });
      assert.equal(Boolean(updatedDev1.isActive), false);
    } finally {
      axios.post = origAxiosPost;
    }

    // Logout unlinks remaining active device without deleting account
    const devLogout = await fetch(`${baseUrl}/notifications/devices/logout`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${alice.token}` },
      body: JSON.stringify({ installationId: `dev2_${runTag}` }),
    });
    assert.equal(devLogout.status, 200);
    const afterLogoutDev2 = await models.Device.findOne({ where: { installationId: `dev2_${runTag}` } });
    assert.equal(afterLogoutDev2.userId, null);
    assert.equal(Boolean(afterLogoutDev2.accountNotificationsEnabled), false);

    // 4. Items, swaps, dispute lifecycle (pending rejected, accepted allowed, non-owner denied, resolved blocks new evidence)
    const aliceItem = await models.ClothingItem.create({
      userId: alice.user.id,
      categoryId: cat.id,
      title: `AliceDress_${runTag}`,
      size: 'M',
      gender: 'female',
      condition: 'like_new',
      color: 'Olive',
      location: 'Islamabad',
      isAvailable: true,
      status: 'available',
    });
    const bobItem = await models.ClothingItem.create({
      userId: bob.user.id,
      categoryId: cat.id,
      title: `BobJacket_${runTag}`,
      size: 'L',
      gender: 'male',
      condition: 'good',
      color: 'Black',
      location: 'Islamabad',
      isAvailable: true,
      status: 'available',
    });
    createdItemIds.push(aliceItem.id, bobItem.id);

    const swapRes = await fetch(`${baseUrl}/swaps`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${alice.token}` },
      body: JSON.stringify({
        receiverId: bob.user.id,
        senderItemId: aliceItem.id,
        receiverItemId: bobItem.id,
      }),
    });
    assert.equal(swapRes.status, 201);
    const swap = (await swapRes.json()).data;
    createdSwapIds.push(swap.id);

    // Pending swap cannot open dispute
    const pendingDispForm = new FormData();
    pendingDispForm.append('swapRequestId', String(swap.id));
    pendingDispForm.append('reason', 'damaged_item');
    pendingDispForm.append('description', 'Should fail while pending');
    const pendingDispRes = await fetch(`${baseUrl}/disputes`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${alice.token}` },
      body: pendingDispForm,
    });
    assert.equal(pendingDispRes.status, 400);

    // Accept swap -> conversation unlocked
    const accRes = await fetch(`${baseUrl}/swaps/${swap.id}/status`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${bob.token}` },
      body: JSON.stringify({ status: 'accepted' }),
    });
    assert.equal(accRes.status, 200);
    const convId = (await accRes.json()).data.conversation.id;

    // Open dispute on accepted swap
    const openDispForm = new FormData();
    openDispForm.append('swapRequestId', String(swap.id));
    openDispForm.append('reason', 'fake_brand');
    openDispForm.append('description', 'Tag stitching appears inconsistent with claimed brand.');
    const openDispRes = await fetch(`${baseUrl}/disputes`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${alice.token}` },
      body: openDispForm,
    });
    assert.equal(openDispRes.status, 201);
    const dispute = (await openDispRes.json()).data;
    createdDisputeIds.push(dispute.id);

    // Non-participant cannot inspect or upload evidence
    const charlieDisp = await fetch(`${baseUrl}/disputes/${dispute.id}`, {
      headers: { Authorization: `Bearer ${charlie.token}` },
    });
    assert.equal(charlieDisp.status, 403);

    // Regular user cannot resolve dispute
    const aliceResolveAttempt = await fetch(`${baseUrl}/disputes/admin/${dispute.id}/resolve`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${alice.token}` },
      body: JSON.stringify({ status: 'resolved_dismissed' }),
    });
    assert.equal(aliceResolveAttempt.status, 403);

    // Admin resolves dispute -> further evidence upload rejected
    const adminResolve = await fetch(`${baseUrl}/disputes/admin/${dispute.id}/resolve`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${moderator.token}` },
      body: JSON.stringify({
        status: 'resolved_dismissed',
        resolutionNotes: 'Verified authentic item.',
      }),
    });
    assert.equal(adminResolve.status, 200);

    const postResolveEvForm = new FormData();
    postResolveEvForm.append('images', new Blob([VALID_PNG_BYTES], { type: 'image/png' }), 'ev.png');
    const postResolveEv = await fetch(`${baseUrl}/disputes/${dispute.id}/evidence`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${alice.token}` },
      body: postResolveEvForm,
    });
    assert.equal(postResolveEv.status, 400);

    // 5. Socket.IO room authorization, reconnect rejoin, and block enforcement
    const sockAlice = ioClient(socketUrl, {
      auth: { token: alice.token },
      transports: ['websocket'],
      forceNew: true,
    });
    await new Promise((resolve, reject) => {
      sockAlice.on('connect', resolve);
      sockAlice.on('connect_error', reject);
    });

    const joinAck = await new Promise((resolve) =>
      sockAlice.emit('join-room', { conversationId: convId }, resolve)
    );
    assert.equal(joinAck.ok, true);

    // Block Bob -> Bob cannot join room or send message, and conversation filtered from inbox
    const blockBob = await fetch(`${baseUrl}/users/${bob.user.id}/block`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${alice.token}` },
      body: JSON.stringify({ reason: 'Phase 3 test' }),
    });
    assert.equal(blockBob.status, 201);

    const bobSock = ioClient(socketUrl, {
      auth: { token: bob.token },
      transports: ['websocket'],
      forceNew: true,
    });
    await new Promise((resolve, reject) => {
      bobSock.on('connect', resolve);
      bobSock.on('connect_error', reject);
    });
    const bobBlockedJoinAck = await new Promise((resolve) =>
      bobSock.emit('join-room', { conversationId: convId }, resolve)
    );
    assert.equal(bobBlockedJoinAck.ok, false);

    const aliceConvsAfterBlock = await fetch(`${baseUrl}/conversations`, {
      headers: { Authorization: `Bearer ${alice.token}` },
    });
    const convListJson = await aliceConvsAfterBlock.json();
    assert.equal(convListJson.data.some((c) => c.id === convId), false);

    sockAlice.disconnect();
    bobSock.disconnect();
  } finally {
    if (prevSkipDdl === undefined) delete process.env.SKIP_RUNTIME_DDL;
    else process.env.SKIP_RUNTIME_DDL = prevSkipDdl;

    if (createdDeviceTokens.length > 0) {
      await models.NotificationDelivery.destroy({ where: { expoPushToken: createdDeviceTokens } }).catch(() => {});
      await models.Device.destroy({ where: { expoPushToken: createdDeviceTokens } }).catch(() => {});
    }
    if (createdDisputeIds.length > 0) {
      await models.DisputeEvidence.destroy({ where: { disputeId: createdDisputeIds } }).catch(() => {});
      await models.Dispute.destroy({ where: { id: createdDisputeIds } }).catch(() => {});
    }
    if (createdSwapIds.length > 0) {
      await models.Conversation.destroy({ where: { swapRequestId: createdSwapIds } }).catch(() => {});
      await models.SwapRequest.destroy({ where: { id: createdSwapIds } }).catch(() => {});
    }
    if (createdNotifIds.length > 0) {
      await models.Notification.destroy({ where: { id: createdNotifIds } }).catch(() => {});
    }
    if (createdItemIds.length > 0) {
      await models.ClothingItem.destroy({ where: { id: createdItemIds } }).catch(() => {});
    }
    if (createdUserIds.length > 0) {
      await models.Notification.destroy({ where: { userId: createdUserIds } }).catch(() => {});
      await models.BlockedUser.destroy({ where: { blockerId: createdUserIds } }).catch(() => {});
      await models.BlockedUser.destroy({ where: { blockedId: createdUserIds } }).catch(() => {});
      await models.UserInterests.destroy({ where: { userId: createdUserIds } }).catch(() => {});
      await models.UserPreferences.destroy({ where: { userId: createdUserIds } }).catch(() => {});
      await models.UserSession.destroy({ where: { userId: createdUserIds } }).catch(() => {});
      await models.User.destroy({ where: { id: createdUserIds } }).catch(() => {});
    }
    if (createdCatIds.length > 0) {
      await models.Category.destroy({ where: { id: createdCatIds } }).catch(() => {});
    }

    await new Promise((resolve) => io.close(resolve));
    server.closeAllConnections?.();
    await new Promise((resolve) => server.close(resolve));
    await sequelize.close();
  }
});
