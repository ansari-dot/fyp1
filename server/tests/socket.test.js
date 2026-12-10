'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const path = require('node:path');

process.env.NODE_ENV = 'test';

const { io: ClientIO } = require(
  require.resolve('socket.io-client', {
    paths: [
      path.resolve(__dirname, '../node_modules'),
      path.resolve(__dirname, '../../client/node_modules'),
    ],
  })
);

const models = require('../models');
const chatService = require('../services/chatService');
const { signAccessToken } = require('../utils/tokens');
const { isOriginAllowed } = require('../middleware/corsMiddleware');
const { initSocketIO } = require('../sockets');

function connectSocket(baseUrl, authToken) {
  return new Promise((resolve, reject) => {
    const socket = ClientIO(baseUrl, {
      auth: authToken ? { token: authToken } : {},
      transports: ['websocket'],
      reconnection: false,
      timeout: 3000,
    });
    socket.once('connected', () => resolve(socket));
    socket.once('connect_error', (err) => {
      socket.close();
      reject(err);
    });
  });
}

test('CORS blocks arbitrary *.vercel.app origins', () => {
  assert.equal(isOriginAllowed('https://attacker-clone.vercel.app'), false);
  assert.equal(isOriginAllowed('http://localhost:5173'), true);
});

test('Socket.IO enforces active account/session, room membership for typing, no email leak, and partner-scoped presence', async (t) => {
  const users = new Map([
    [1, { id: 1, role: 'user', name: 'Alice', email: 'alice@secret.com', status: 'active' }],
    [2, { id: 2, role: 'user', name: 'Bob', email: 'bob@secret.com', status: 'active' }],
    [3, { id: 3, role: 'user', name: 'Stranger', email: 'stranger@secret.com', status: 'active' }],
    [4, { id: 4, role: 'user', name: 'BlockedUser', email: 'blocked@secret.com', status: 'blocked' }],
  ]);

  const sessions = new Map([
    ['sid-1', { id: 'sid-1', userId: 1, revokedAt: null, expiresAt: new Date(Date.now() + 3600_000) }],
    ['sid-2', { id: 'sid-2', userId: 2, revokedAt: null, expiresAt: new Date(Date.now() + 3600_000) }],
    ['sid-3', { id: 'sid-3', userId: 3, revokedAt: null, expiresAt: new Date(Date.now() + 3600_000) }],
    ['sid-4', { id: 'sid-4', userId: 4, revokedAt: null, expiresAt: new Date(Date.now() + 3600_000) }],
    ['sid-revoked', { id: 'sid-revoked', userId: 1, revokedAt: new Date(), expiresAt: new Date(Date.now() + 3600_000) }],
  ]);

  // Swap only exists between user 1 (Alice) and user 2 (Bob) -> conversation 99
  t.mock.method(models.User, 'findByPk', async (id) => users.get(id) || null);
  t.mock.method(models.UserSession, 'findOne', async ({ where }) => {
    const sess = sessions.get(where.id);
    if (!sess || sess.userId !== where.userId) return null;
    return sess;
  });
  t.mock.method(models.SwapRequest, 'findAll', async ({ where }) => {
    const orConds = where[models.Sequelize.Op.or] || [];
    const involvesAliceOrBob = orConds.some((c) => c.senderId === 1 || c.receiverId === 1 || c.senderId === 2 || c.receiverId === 2);
    if (involvesAliceOrBob) {
      return [{ senderId: 1, receiverId: 2 }];
    }
    return [];
  });
  t.mock.method(chatService, 'ensureParticipant', async (conversationId, userId) => {
    if (Number(conversationId) === 99 && (userId === 1 || userId === 2)) {
      return { conversation: { id: 99 }, swap: { senderId: 1, receiverId: 2 } };
    }
    throw new Error('Forbidden');
  });

  const httpServer = http.createServer();
  const ioServer = initSocketIO(httpServer);
  await new Promise((resolve) => httpServer.listen(0, '127.0.0.1', resolve));
  const baseUrl = `http://127.0.0.1:${httpServer.address().port}`;

  const tokenAlice = signAccessToken({ id: 1, role: 'user', email: 'alice@secret.com', sid: 'sid-1' });
  const tokenBob = signAccessToken({ id: 2, role: 'user', email: 'bob@secret.com', sid: 'sid-2' });
  const tokenStranger = signAccessToken({ id: 3, role: 'user', email: 'stranger@secret.com', sid: 'sid-3' });
  const tokenBlocked = signAccessToken({ id: 4, role: 'user', email: 'blocked@secret.com', sid: 'sid-4' });
  const tokenRevoked = signAccessToken({ id: 1, role: 'user', email: 'alice@secret.com', sid: 'sid-revoked' });

  let sAlice;
  let sBob;
  let sStranger;

  try {
    // 1. Revoked session rejected
    await assert.rejects(() => connectSocket(baseUrl, tokenRevoked), /Session expired or revoked/);

    // 2. Blocked user rejected
    await assert.rejects(() => connectSocket(baseUrl, tokenBlocked), /Account is not active/);

    // Connect Stranger & Bob first
    sStranger = await connectSocket(baseUrl, tokenStranger);
    sBob = await connectSocket(baseUrl, tokenBob);

    let strangerSawPresence = false;
    sStranger.on('presence:update', (evt) => {
      if (evt.userId === 1) strangerSawPresence = true;
    });

    let bobSawAliceOnline = false;
    const bobOnlinePromise = new Promise((resolve) => {
      sBob.on('presence:update', (evt) => {
        if (evt.userId === 1 && evt.online === true) {
          bobSawAliceOnline = true;
          resolve();
        }
      });
    });

    // Connect Alice
    sAlice = await connectSocket(baseUrl, tokenAlice);
    await bobOnlinePromise;
    await new Promise((r) => setTimeout(r, 80));

    assert.equal(bobSawAliceOnline, true, 'Partner Bob should receive presence:update');
    assert.equal(strangerSawPresence, false, 'Stranger must NOT receive global presence:update');

    // 3. Stranger querying presence:get for Alice returns [] (filtered out)
    const strangerPresenceResp = await new Promise((resolve) => {
      sStranger.emit('presence:get', { userIds: [1] }, resolve);
    });
    assert.equal(strangerPresenceResp.ok, true);
    assert.deepEqual(strangerPresenceResp.states, []);

    // Bob joins conversation 99
    await new Promise((resolve, reject) => {
      sBob.emit('join-room', { conversationId: 99 }, (ack) => (ack?.ok ? resolve() : reject(new Error(ack?.error))));
    });

    // 4. Typing WITHOUT joining room must NOT broadcast to Bob
    const typingEvents = [];
    sBob.on('typing-indicator', (payload) => typingEvents.push(payload));

    sAlice.emit('typing', { conversationId: 99 });
    await new Promise((r) => setTimeout(r, 80));
    assert.equal(typingEvents.length, 0, 'Socket not in room cannot emit typing-indicator');

    // 5. Typing AFTER joining room succeeds and emits name without email
    await new Promise((resolve, reject) => {
      sAlice.emit('join-room', { conversationId: 99 }, (ack) => (ack?.ok ? resolve() : reject(new Error(ack?.error))));
    });
    const typingPromise = new Promise((resolve) => {
      sBob.once('typing-indicator', resolve);
    });
    sAlice.emit('typing', { conversationId: 99 });
    const typingPayload = await typingPromise;
    assert.equal(typingPayload.userId, 1);
    assert.equal(typingPayload.userName, 'Alice');
    assert.equal(JSON.stringify(typingPayload).includes('alice@secret.com'), false);
  } finally {
    sAlice?.close();
    sBob?.close();
    sStranger?.close();
    ioServer.close();
    await new Promise((r) => httpServer.close(r));
  }
});
