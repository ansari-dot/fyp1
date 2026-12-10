'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const express = require('express');
const crypto = require('crypto');

process.env.NODE_ENV = 'test';

const env = require('../config/env');
const models = require('../models');
const { hashToken, signAccessToken } = require('../utils/tokens');
const authService = require('../services/authService');
const authRoutes = require('../routes/auth.routes');
const { authenticate } = require('../middleware/authMiddleware');
const { errorHandler } = require('../middleware/errorHandler');
const { detectImageMimeFromMagicBytes } = require('../middleware/uploadMiddleware');
const { sanitize } = require('../middleware/auditLogger');
const emailTemplates = require('../utils/emailTemplates');
const emailService = require('../services/emailService');

function makeHttpApp() {
  const app = express();
  app.use(express.json());
  app.use('/api/v1/auth', authRoutes);
  app.get('/api/v1/protected', authenticate, (req, res) => {
    res.json({ success: true, userId: req.user.id, sid: req.sessionId });
  });
  app.use(errorHandler);
  return app;
}

function startServer(app) {
  return new Promise((resolve) => {
    const server = http.createServer(app);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, baseUrl: `http://127.0.0.1:${addr.port}` });
    });
  });
}

test('env validation rejects placeholder secrets in production mode', () => {
  assert.equal(env.isWeakOrPlaceholderSecret('change_me_in_production_min_32_chars'), true);
  assert.equal(env.isWeakOrPlaceholderSecret('short'), true);
  assert.equal(env.isWeakOrPlaceholderSecret(crypto.randomBytes(32).toString('hex')), false);

  const { spawnSync } = require('node:child_process');
  const child = spawnSync(
    process.execPath,
    ['-e', "require('./config/env')"],
    {
      cwd: require('node:path').resolve(__dirname, '..'),
      env: {
        ...process.env,
        NODE_ENV: 'production',
        JWT_SECRET: 'change_me_not_a_real_production_secret_1234',
        JWT_REFRESH_SECRET: crypto.randomBytes(32).toString('hex'),
      },
      encoding: 'utf8',
    }
  );
  assert.notEqual(child.status, 0);
  assert.match(child.stderr, /FATAL: JWT_SECRET/);
});

test('authenticate rejects ?token= query string parameter', async () => {
  const app = makeHttpApp();
  const { server, baseUrl } = await startServer(app);
  try {
    const token = signAccessToken({ id: 1, role: 'user', email: 'a@b.com', sid: 'sid-1' });
    const res = await fetch(`${baseUrl}/api/v1/protected?token=${encodeURIComponent(token)}`);
    assert.equal(res.status, 401);
  } finally {
    await new Promise((r) => server.close(r));
  }
});

test('OTP registration persistence, brute-force attempt limit, cooldown, session rotation & reuse detection', async (t) => {
  const pendingStore = new Map();
  const usersStore = new Map();
  const sessionsStore = new Map();
  let nextUserId = 1;

  // Stub email delivery to capture OTP without SMTP or leaking HTML to logs
  let capturedOtp = null;
  t.mock.method(emailService, 'sendOtpEmail', async (_to, _name, htmlOrOtp) => {
    capturedOtp = String(htmlOrOtp);
    return { mocked: true };
  });

  t.mock.method(models.sequelize, 'transaction', async (fn) => fn({ LOCK: { UPDATE: 'UPDATE' } }));

  const makePendingRecord = (row) => ({
    ...row,
    async update(patch) {
      Object.assign(row, patch);
      return this;
    },
    async destroy() {
      pendingStore.delete(row.email);
    },
  });

  t.mock.method(models.User, 'findOne', async ({ where } = {}) => {
    if (where?.email) {
      const found = Array.from(usersStore.values()).find((u) => u.email === where.email);
      return found || null;
    }
    if (where?.resetToken) {
      return Array.from(usersStore.values()).find((u) => u.resetToken === where.resetToken) || null;
    }
    return null;
  });

  t.mock.method(models.User, 'findByPk', async (id) => usersStore.get(id) || null);

  t.mock.method(models.User, 'create', async (data) => {
    const id = nextUserId++;
    const userObj = {
      ...data,
      id,
      status: data.status || 'active',
      role: data.role || 'user',
      comparePassword: async () => true,
      toJSON() {
        const clone = { ...this };
        delete clone.password;
        delete clone.passwordHash;
        return clone;
      },
      async save() {
        return this;
      },
    };
    usersStore.set(id, userObj);
    return userObj;
  });

  t.mock.method(models.UserPreferences, 'create', async () => ({ id: 1 }));

  t.mock.method(models.PendingRegistration, 'findOne', async ({ where }) => {
    const row = pendingStore.get(where.email);
    return row ? makePendingRecord(row) : null;
  });

  t.mock.method(models.PendingRegistration, 'create', async (data) => {
    pendingStore.set(data.email, { ...data });
    return makePendingRecord(pendingStore.get(data.email));
  });

  t.mock.method(models.PendingRegistration, 'upsert', async (data) => {
    pendingStore.set(data.email, { ...data });
    return [makePendingRecord(pendingStore.get(data.email)), true];
  });

  t.mock.method(models.PendingRegistration, 'destroy', async ({ where }) => {
    pendingStore.delete(where.email);
    return 1;
  });

  t.mock.method(models.UserSession, 'create', async (data) => {
    const rec = {
      ...data,
      async update(patch) {
        Object.assign(rec, patch);
        return rec;
      },
    };
    sessionsStore.set(rec.id, rec);
    return rec;
  });

  t.mock.method(models.UserSession, 'findOne', async ({ where }) => {
    for (const s of sessionsStore.values()) {
      if (where.tokenHash && s.tokenHash === where.tokenHash) return s;
      if (where.id && s.id === where.id && (!where.userId || s.userId === where.userId)) return s;
    }
    return null;
  });

  t.mock.method(models.UserSession, 'update', async (patch, { where }) => {
    let count = 0;
    for (const s of sessionsStore.values()) {
      const matchFamily = !where.familyId || s.familyId === where.familyId;
      const matchUser = !where.userId || s.userId === where.userId;
      const matchRevoked = where.revokedAt !== null || s.revokedAt === null;
      if (matchFamily && matchUser && matchRevoked) {
        if (where[models.Sequelize.Op.or]) {
          const conds = where[models.Sequelize.Op.or];
          const hit = conds.some(
            (c) => (c.id && s.id === c.id) || (c.tokenHash && s.tokenHash === c.tokenHash)
          );
          if (!hit) continue;
        }
        Object.assign(s, patch);
        count++;
      }
    }
    return [count];
  });

  // 1. Register persists hashed PendingRegistration and sends 6-digit OTP
  const reg = await authService.register({
    name: 'Test User',
    email: '  TEST@Example.com ',
    password: 'StrongPassword1',
    gender: 'female',
  });
  assert.equal(reg.email, 'test@example.com');
  assert.match(capturedOtp, /^\d{6}$/);

  const storedPending = pendingStore.get('test@example.com');
  assert.ok(storedPending);
  assert.notEqual(storedPending.otpHash, capturedOtp, 'Raw OTP must not be stored');

  // 2. Resend cooldown (<60s) throws 429
  await assert.rejects(
    () => authService.resendOtp('test@example.com'),
    (err) => err.statusCode === 429
  );

  // 3. Brute force protection: 5 wrong OTP attempts invalidate pending record
  for (let i = 1; i <= 5; i++) {
    await assert.rejects(
      () => authService.verifyOtp('test@example.com', '000000'),
      (err) => err.statusCode === (i === 5 ? 429 : 400)
    );
  }
  assert.equal(pendingStore.has('test@example.com'), false, 'Pending registration cleared after 5 attempts');

  // Re-register to get valid OTP and complete verification
  capturedOtp = null;
  await authService.register({
    name: 'Test User',
    email: 'test@example.com',
    password: 'StrongPassword1',
    gender: 'female',
  });
  const verified = await authService.verifyOtp('TEST@example.com', capturedOtp);
  assert.ok(verified.accessToken);
  assert.ok(verified.refreshToken);
  assert.equal(sessionsStore.size, 1);

  const firstSession = Array.from(sessionsStore.values())[0];
  assert.notEqual(firstSession.tokenHash, verified.refreshToken, 'Refresh token must be hashed in DB');

  // 4. Refresh rotation issues new pair and revokes old session
  const rotated = await authService.refreshAccessToken(verified.refreshToken);
  assert.notEqual(rotated.refreshToken, verified.refreshToken);
  assert.notEqual(firstSession.revokedAt, null);

  // 5. Protected route accepts rotated access token, rejects after logout or replay
  const app = makeHttpApp();
  const { server, baseUrl } = await startServer(app);
  try {
    const okRes = await fetch(`${baseUrl}/api/v1/protected`, {
      headers: { Authorization: `Bearer ${rotated.accessToken}` },
    });
    assert.equal(okRes.status, 200);

    // Replay old refreshToken -> reuse detection revokes entire family
    await assert.rejects(
      () => authService.refreshAccessToken(verified.refreshToken),
      (err) => err.statusCode === 401 && /reuse detected/i.test(err.message)
    );

    // Even the newer rotated token's family is now revoked!
    await assert.rejects(
      () => authService.refreshAccessToken(rotated.refreshToken),
      (err) => err.statusCode === 401
    );

    // And the access token bound to that revoked session fails authenticate()
    const revokedRes = await fetch(`${baseUrl}/api/v1/protected`, {
      headers: { Authorization: `Bearer ${rotated.accessToken}` },
    });
    assert.equal(revokedRes.status, 401);
  } finally {
    await new Promise((r) => server.close(r));
  }
});

test('Google exchange codes are strictly single-use', async (t) => {
  const sessions = [];
  t.mock.method(models.User, 'findByPk', async (id) => ({
    id,
    role: 'user',
    email: 'google@example.com',
    status: 'active',
    toJSON() {
      return { id: this.id, role: this.role, email: this.email };
    },
  }));
  t.mock.method(models.UserSession, 'create', async (data) => {
    sessions.push(data);
    return data;
  });

  const code = authService.createGoogleExchangeCode(42);
  const res = await authService.exchangeGoogleCode(code);
  assert.equal(res.user.id, 42);
  assert.ok(res.accessToken);
  assert.equal(sessions.length, 1);

  // Second attempt with same code fails
  await assert.rejects(
    () => authService.exchangeGoogleCode(code),
    (err) => err.statusCode === 401
  );
});

test('Upload magic-byte detection, HTML escaping, audit redaction & errorHandler redaction', () => {
  assert.equal(detectImageMimeFromMagicBytes(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0])), 'image/jpeg');
  assert.equal(
    detectImageMimeFromMagicBytes(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0])),
    'image/png'
  );
  assert.equal(detectImageMimeFromMagicBytes(Buffer.from('RIFF1234WEBPxxxx')), 'image/webp');
  assert.equal(detectImageMimeFromMagicBytes(Buffer.from('<script>alert(1)</script>')), null);

  const rendered = emailTemplates.verifyEmail('<img src=x onerror=alert(1)>', 'https://example.com');
  assert.equal(rendered.includes('<img src=x'), false);
  assert.equal(rendered.includes('&lt;img src=x'), true);

  const redacted = sanitize({
    action: 'reset',
    refreshToken: 'secret-refresh',
    nested: { otp: '123456', userCode: 'abc', keep: 'ok' },
  });
  assert.equal(redacted.refreshToken, '[REDACTED]');
  assert.equal(redacted.nested.otp, '[REDACTED]');
  assert.equal(redacted.nested.userCode, '[REDACTED]');
  assert.equal(redacted.nested.keep, 'ok');

  let capturedJson = null;
  const fakeRes = {
    statusCode: 0,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      capturedJson = body;
      return this;
    },
  };
  errorHandler(
    {
      name: 'SequelizeValidationError',
      errors: [{ path: 'password', message: 'too weak', value: 'MyPlainPassword123' }],
    },
    { method: 'POST', originalUrl: '/test', ip: '127.0.0.1' },
    fakeRes,
    () => {}
  );
  assert.equal(fakeRes.statusCode, 422);
  assert.equal('value' in capturedJson.details[0], false);
});
