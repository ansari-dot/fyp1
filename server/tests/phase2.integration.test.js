'use strict';

/**
 * Phase 2 Real MySQL Integration & Authorization Test Suite
 *
 * Uses the real Express app (`require('../app')`) and real local MySQL database,
 * creating isolated test records (tagged with a unique run prefix) and cleaning
 * them up unconditionally on completion without touching existing data.
 *
 * External I/O (Cloudinary uploads and SMTP email delivery) is mocked.
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const crypto = require('crypto');

process.env.NODE_ENV = 'test';

const app = require('../app');
const models = require('../models');
const { applyPhase2Migration } = require('../scripts/runPhase2Migration');
const { hashToken, signAccessToken } = require('../utils/tokens');
const cloudinaryService = require('../services/cloudinaryService');
const emailService = require('../services/emailService');

const VALID_PNG_BYTES = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
  0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
]);

function startHttpServer() {
  return new Promise((resolve) => {
    const server = http.createServer(app);
    server.listen(0, '127.0.0.1', () => {
      resolve({ server, baseUrl: `http://127.0.0.1:${server.address().port}/api/v1` });
    });
  });
}

test('Phase 2 end-to-end backend APIs, DB schema, ownership, geolocation, concurrency & blocking (Real MySQL)', async (t) => {
  await models.sequelize.authenticate();
  await applyPhase2Migration();

  const runTag = `p2_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
  const createdUserIds = [];
  const createdCategoryIds = [];
  const createdItemIds = [];
  const createdSwapIds = [];
  const createdNotifIds = [];

  t.mock.method(cloudinaryService, 'uploadMultiple', async (files) =>
    files.map((_f, idx) => ({
      url: `https://res.cloudinary.com/demo/image/upload/${runTag}_${idx}.png`,
      publicId: `${runTag}_pub_${idx}`,
    }))
  );
  t.mock.method(cloudinaryService, 'deleteImage', async () => ({ result: 'ok' }));
  t.mock.method(emailService, 'sendSwapRequestEmail', async () => ({ mocked: true }));
  t.mock.method(emailService, 'sendSwapAcceptedEmail', async () => ({ mocked: true }));
  t.mock.method(emailService, 'sendSwapNotification', async () => ({ mocked: true }));
  t.mock.method(emailService, 'sendGenericEmail', async () => ({ mocked: true }));

  const createTestUserWithSession = async (label, extra = {}) => {
    const user = await models.User.create({
      name: `${label}_${runTag}`,
      email: `${label}_${runTag}@test.local`,
      password: 'Password123',
      gender: 'female',
      location: 'Islamabad',
      isVerified: true,
      status: 'active',
      ...extra,
    });
    createdUserIds.push(user.id);
    await models.UserPreferences.create({ userId: user.id });

    const sid = crypto.randomUUID();
    const refreshToken = `rt_${crypto.randomBytes(16).toString('hex')}`;
    await models.UserSession.create({
      id: sid,
      userId: user.id,
      tokenHash: hashToken(refreshToken),
      familyId: crypto.randomUUID(),
      installationId: `inst-${label}`,
      expiresAt: new Date(Date.now() + 3600_000),
    });

    const token = signAccessToken({
      id: user.id,
      role: user.role,
      email: user.email,
      sid,
    });
    return { user, token, sid };
  };

  const { server, baseUrl } = await startHttpServer();

  try {
    const category = await models.Category.create({
      name: `Cat_${runTag}`,
      description: 'Test category',
      isActive: true,
    });
    createdCategoryIds.push(category.id);

    const alice = await createTestUserWithSession('alice', {
      latitude: 33.6844,
      longitude: 73.0479,
    });
    const bob = await createTestUserWithSession('bob', {
      latitude: 33.6938,
      longitude: 73.0652,
    });
    const charlie = await createTestUserWithSession('charlie', {
      latitude: 33.72,
      longitude: 73.09,
    });

    // 1. Onboarding endpoint sets onboardingCompleted, preferences, interests & coords
    const onboardRes = await fetch(`${baseUrl}/users/me/onboarding`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${alice.token}`,
      },
      body: JSON.stringify({
        preferredStyles: ['Minimalist', 'Vintage'],
        preferredCategories: [category.id],
        preferredSizes: ['M', 'L'],
        preferredGender: 'female',
        preferredRadiusKm: 15,
        location: 'F-7 Islamabad',
        latitude: 33.7215,
        longitude: 73.0561,
      }),
    });
    assert.equal(onboardRes.status, 200);
    const onboardJson = await onboardRes.json();
    assert.equal(onboardJson.data.user.onboardingCompleted, true);
    assert.equal(onboardJson.data.preferences.preferredRadiusKm, 15);
    assert.deepEqual(onboardJson.data.preferences.preferredStyles, ['Minimalist', 'Vintage']);

    // 2. Listing creation with real PNG magic bytes & geolocation coordinates
    const createItemViaHttp = async (token, fields) => {
      const form = new FormData();
      for (const [k, v] of Object.entries(fields)) {
        form.append(k, String(v));
      }
      form.append('images', new Blob([VALID_PNG_BYTES], { type: 'image/png' }), 'test.png');

      const res = await fetch(`${baseUrl}/items`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: form,
      });
      const json = await res.json();
      if (json?.data?.id) createdItemIds.push(json.data.id);
      return { res, json };
    };

    const { res: aliceItemRes, json: aliceItemJson } = await createItemViaHttp(alice.token, {
      title: `AliceJacket_${runTag}`,
      categoryId: category.id,
      size: 'M',
      gender: 'female',
      condition: 'like_new',
      color: 'Olive',
      sleeveLength: 'long',
      pattern: 'plain',
      occasion: 'casual',
      season: 'winter',
      location: 'F-7 Islamabad',
      latitude: 33.6844,
      longitude: 73.0479,
    });
    assert.equal(aliceItemRes.status, 201);
    const aliceItem = aliceItemJson.data;

    // Bob creates 2 items: one near (~1.9km from 33.6844,73.0479), one far (~16km)
    const { res: bobNearRes, json: bobNearJson } = await createItemViaHttp(bob.token, {
      title: `BobNearCoat_${runTag}`,
      categoryId: category.id,
      size: 'L',
      gender: 'unisex',
      condition: 'good',
      color: 'Black',
      sleeveLength: 'long',
      pattern: 'plain',
      occasion: 'formal',
      season: 'winter',
      location: 'G-9 Islamabad',
      latitude: 33.6938,
      longitude: 73.0652,
    });
    assert.equal(bobNearRes.status, 201);
    const bobNearItem = bobNearJson.data;

    const { res: bobFarRes, json: bobFarJson } = await createItemViaHttp(bob.token, {
      title: `BobFarShirt_${runTag}`,
      categoryId: category.id,
      size: 'L',
      gender: 'male',
      condition: 'new',
      color: 'White',
      sleeveLength: 'short',
      pattern: 'plain',
      occasion: 'casual',
      season: 'summer',
      location: 'Taxila',
      latitude: 33.746,
      longitude: 72.799,
    });
    assert.equal(bobFarRes.status, 201);
    const bobFarItem = bobFarJson.data;

    // Spoofed/non-owner listing edit must return 403
    const forbiddenEdit = await fetch(`${baseUrl}/items/${bobNearItem.id}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${charlie.token}`,
      },
      body: JSON.stringify({ title: 'HijackedTitle' }),
    });
    assert.equal(forbiddenEdit.status, 403);

    // Non-owner /items/user/:id must hide unavailable items while owner sees all
    await models.ClothingItem.update(
      { isAvailable: false, status: 'unavailable' },
      { where: { id: bobFarItem.id } }
    );
    const publicCloset = await fetch(`${baseUrl}/items/user/${bob.user.id}`, {
      headers: { Authorization: `Bearer ${alice.token}` },
    });
    const publicClosetJson = await publicCloset.json();
    assert.equal(publicClosetJson.data.some((i) => i.id === bobFarItem.id), false);

    const ownerCloset = await fetch(`${baseUrl}/items/user/${bob.user.id}`, {
      headers: { Authorization: `Bearer ${bob.token}` },
    });
    const ownerClosetJson = await ownerCloset.json();
    assert.equal(ownerClosetJson.data.some((i) => i.id === bobFarItem.id), true);

    // Restore bobFarItem availability for nearby test
    await models.ClothingItem.update(
      { isAvailable: true, status: 'available' },
      { where: { id: bobFarItem.id } }
    );

    // 3. Haversine Nearby endpoint (/items/nearby) + privacy showDistance enforcement
    const nearbyBad = await fetch(`${baseUrl}/items/nearby?lat=999&lng=73`, {
      headers: { Authorization: `Bearer ${alice.token}` },
    });
    assert.equal(nearbyBad.status, 422);

    const nearbyRes = await fetch(
      `${baseUrl}/items/nearby?lat=33.6844&lng=73.0479&radius=5&categoryId=${category.id}`,
      { headers: { Authorization: `Bearer ${alice.token}` } }
    );
    assert.equal(nearbyRes.status, 200);
    const nearbyJson = await nearbyRes.json();
    const nearbyIds = nearbyJson.data.map((i) => i.id);
    assert.equal(nearbyIds.includes(bobNearItem.id), true, 'Nearby item within 5km should appear');
    assert.equal(nearbyIds.includes(bobFarItem.id), false, 'Far item (>20km) must be excluded');
    assert.equal(nearbyIds.includes(aliceItem.id), false, 'Own item excluded from nearby feed');

    // Privacy: when Bob disables showDistance, his items no longer expose proximity in /items/nearby
    const privRes = await fetch(`${baseUrl}/users/me/privacy`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${bob.token}`,
      },
      body: JSON.stringify({ showDistance: false, isProfilePublic: false }),
    });
    assert.equal(privRes.status, 200);

    const nearbyHiddenRes = await fetch(
      `${baseUrl}/items/nearby?lat=33.6844&lng=73.0479&radius=5&categoryId=${category.id}`,
      { headers: { Authorization: `Bearer ${alice.token}` } }
    );
    const nearbyHiddenJson = await nearbyHiddenRes.json();
    assert.equal(nearbyHiddenJson.data.some((i) => i.id === bobNearItem.id), false);

    // Restore Bob showDistance for remaining tests and check private profile view
    const bobPubProfile = await fetch(`${baseUrl}/users/${bob.user.id}`, {
      headers: { Authorization: `Bearer ${alice.token}` },
    });
    const bobPubJson = await bobPubProfile.json();
    assert.equal(bobPubJson.data.isProfilePublic, false);
    assert.equal(bobPubJson.data.latitude, undefined);

    // 4. Blocking enforcement: block Bob -> hides Bob items & blocks swap proposals; unblock restores
    const blockRes = await fetch(`${baseUrl}/users/${bob.user.id}/block`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${alice.token}`,
      },
      body: JSON.stringify({ reason: 'Test block' }),
    });
    assert.equal(blockRes.status, 201);

    const blockedCatalog = await fetch(`${baseUrl}/items?categoryId=${category.id}`, {
      headers: { Authorization: `Bearer ${alice.token}` },
    });
    const blockedCatalogJson = await blockedCatalog.json();
    assert.equal(blockedCatalogJson.data.some((i) => i.userId === bob.user.id), false);

    const blockedSwapAttempt = await fetch(`${baseUrl}/swaps`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${alice.token}`,
      },
      body: JSON.stringify({
        receiverId: bob.user.id,
        senderItemId: aliceItem.id,
        receiverItemId: bobNearItem.id,
      }),
    });
    assert.equal(blockedSwapAttempt.status, 403);

    const unblockRes = await fetch(`${baseUrl}/users/${bob.user.id}/block`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${alice.token}` },
    });
    assert.equal(unblockRes.status, 200);

    // 5. Concurrent swap creation race guard + lifecycle + messaging membership + dispute privacy
    const swapPayload = JSON.stringify({
      receiverId: bob.user.id,
      senderItemId: aliceItem.id,
      receiverItemId: bobNearItem.id,
      message: 'Swap proposal',
    });

    const [swapTry1, swapTry2] = await Promise.all([
      fetch(`${baseUrl}/swaps`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${alice.token}` },
        body: swapPayload,
      }),
      fetch(`${baseUrl}/swaps`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${alice.token}` },
        body: swapPayload,
      }),
    ]);

    const swapStatuses = [swapTry1.status, swapTry2.status].sort((a, b) => a - b);
    assert.deepEqual(swapStatuses, [201, 409], 'One concurrent swap must succeed (201) and duplicate must conflict (409)');

    const createdSwapJson = swapTry1.status === 201 ? await swapTry1.json() : await swapTry2.json();
    const swapId = createdSwapJson.data.id;
    createdSwapIds.push(swapId);

    // Accept swap (only receiver Bob allowed)
    const charlieAccept = await fetch(`${baseUrl}/swaps/${swapId}/status`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${charlie.token}` },
      body: JSON.stringify({ status: 'accepted' }),
    });
    assert.equal(charlieAccept.status, 403);

    const bobAccept = await fetch(`${baseUrl}/swaps/${swapId}/status`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${bob.token}` },
      body: JSON.stringify({ status: 'accepted' }),
    });
    assert.equal(bobAccept.status, 200);
    const acceptedSwapJson = await bobAccept.json();
    const conversationId = acceptedSwapJson.data.conversation.id;

    // Non-participant Charlie cannot read or send messages in conversation
    const charlieReadChat = await fetch(`${baseUrl}/conversations/${conversationId}/messages`, {
      headers: { Authorization: `Bearer ${charlie.token}` },
    });
    assert.equal(charlieReadChat.status, 403);

    const aliceSendMsg = await fetch(`${baseUrl}/conversations/${conversationId}/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${alice.token}` },
      body: JSON.stringify({ message: 'Hello Bob, meet at Centaurus?' }),
    });
    assert.equal(aliceSendMsg.status, 201);

    // Mutual completion -> completed + review + dispute (with NO email leak!)
    await fetch(`${baseUrl}/swaps/${swapId}/status`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${alice.token}` },
      body: JSON.stringify({ status: 'completed' }),
    });
    const bobComplete = await fetch(`${baseUrl}/swaps/${swapId}/status`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${bob.token}` },
      body: JSON.stringify({ status: 'completed' }),
    });
    assert.equal(bobComplete.status, 200);
    const bobCompleteJson = await bobComplete.json();
    assert.equal(bobCompleteJson.data.status, 'completed');

    const reviewRes = await fetch(`${baseUrl}/reviews`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${alice.token}` },
      body: JSON.stringify({
        swapRequestId: swapId,
        revieweeId: bob.user.id,
        rating: 5,
        comment: 'Smooth swap',
      }),
    });
    assert.equal(reviewRes.status, 201);

    const disputeForm = new FormData();
    disputeForm.append('swapRequestId', String(swapId));
    disputeForm.append('reason', 'other');
    disputeForm.append('description', 'Testing dispute creation privacy and validation');
    const disputeRes = await fetch(`${baseUrl}/disputes`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${alice.token}` },
      body: disputeForm,
    });
    assert.equal(disputeRes.status, 201);
    const disputeJson = await disputeRes.json();
    assert.equal(disputeJson.data.respondent.email, undefined, 'Dispute respondent email must not leak to regular initiator');

    // 6. Notification ownership isolation
    const bobNotif = await models.Notification.create({
      userId: bob.user.id,
      type: 'system',
      title: 'Private Alert',
      message: 'Bob only notification',
    });
    createdNotifIds.push(bobNotif.id);

    const aliceReadBobNotif = await fetch(`${baseUrl}/notifications/${bobNotif.id}/read`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${alice.token}` },
    });
    assert.notEqual(aliceReadBobNotif.status, 200);

    // 7. Active sessions & Delete account anonymization
    const sessionsRes = await fetch(`${baseUrl}/auth/sessions`, {
      headers: { Authorization: `Bearer ${charlie.token}` },
    });
    assert.equal(sessionsRes.status, 200);
    const sessionsJson = await sessionsRes.json();
    assert.equal(sessionsJson.data.length, 1);
    assert.equal(sessionsJson.data[0].isCurrent, true);
    assert.equal(sessionsJson.data[0].tokenHash, undefined);

    // Wrong password rejected
    const badDeleteRes = await fetch(`${baseUrl}/users/me`, {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${charlie.token}` },
      body: JSON.stringify({ password: 'WrongPassword1' }),
    });
    assert.equal(badDeleteRes.status, 401);

    // Valid password anonymizes account & revokes session
    const goodDeleteRes = await fetch(`${baseUrl}/users/me`, {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${charlie.token}` },
      body: JSON.stringify({ password: 'Password123' }),
    });
    assert.equal(goodDeleteRes.status, 200);

    const charlieAfter = await models.User.findByPk(charlie.user.id);
    assert.equal(charlieAfter.status, 'blocked');
    assert.equal(charlieAfter.name, 'Deleted User');

    const postDeleteAuth = await fetch(`${baseUrl}/users/me`, {
      headers: { Authorization: `Bearer ${charlie.token}` },
    });
    assert.equal(postDeleteAuth.status, 401);
  } finally {
    await new Promise((r) => server.close(r));

    // Deterministic cleanup of test-created rows in FK-safe reverse order
    if (createdSwapIds.length > 0) {
      await models.Dispute.destroy({ where: { swapRequestId: createdSwapIds } }).catch(() => {});
      await models.Review.destroy({ where: { swapRequestId: createdSwapIds } }).catch(() => {});
      const convs = await models.Conversation.findAll({
        where: { swapRequestId: createdSwapIds },
        attributes: ['id'],
      }).catch(() => []);
      const convIds = convs.map((c) => c.id);
      if (convIds.length > 0) {
        await models.Message.destroy({ where: { conversationId: convIds } }).catch(() => {});
        await models.Conversation.destroy({ where: { id: convIds } }).catch(() => {});
      }
      await models.SwapRequest.destroy({ where: { id: createdSwapIds } }).catch(() => {});
    }
    if (createdUserIds.length > 0) {
      await models.Notification.destroy({ where: { userId: createdUserIds } }).catch(() => {});
      await models.BlockedUser.destroy({ where: { blockerId: createdUserIds } }).catch(() => {});
      await models.BlockedUser.destroy({ where: { blockedId: createdUserIds } }).catch(() => {});
      await models.SavedItem.destroy({ where: { userId: createdUserIds } }).catch(() => {});
    }
    if (createdNotifIds.length > 0) {
      await models.Notification.destroy({ where: { id: createdNotifIds } }).catch(() => {});
    }
    if (createdItemIds.length > 0) {
      await models.ClothingImage.destroy({ where: { itemId: createdItemIds } }).catch(() => {});
      await models.ItemFeatures.destroy({ where: { itemId: createdItemIds } }).catch(() => {});
      await models.ClothingItem.destroy({ where: { id: createdItemIds } }).catch(() => {});
    }
    if (createdUserIds.length > 0) {
      await models.UserInterests.destroy({ where: { userId: createdUserIds } }).catch(() => {});
      await models.UserPreferences.destroy({ where: { userId: createdUserIds } }).catch(() => {});
      await models.UserSession.destroy({ where: { userId: createdUserIds } }).catch(() => {});
      await models.User.destroy({ where: { id: createdUserIds } }).catch(() => {});
    }
    if (createdCategoryIds.length > 0) {
      await models.Category.destroy({ where: { id: createdCategoryIds } }).catch(() => {});
    }
    await models.sequelize.close().catch(() => {});
  }
});
