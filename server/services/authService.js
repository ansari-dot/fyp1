'use strict';

const crypto = require('crypto');
const bcrypt = require('bcrypt');
const { Op } = require('sequelize');
const { User, UserPreferences, UserSession, PendingRegistration, sequelize } = require('../models');
const ApiError = require('../utils/ApiError');
const {
  signAccessToken,
  signRefreshToken,
  randomToken,
  hashToken,
  verifyRefreshToken,
} = require('../utils/tokens');
const env = require('../config/env');
const emailService = require('./emailService');
const { parseDbDate } = require('../utils/dateUtils');
const logger = require('../utils/logger');

const MAX_OTP_ATTEMPTS = 5;
const OTP_TTL_MS = 10 * 60 * 1000;
const OTP_RESEND_COOLDOWN_MS = 60 * 1000;
const GOOGLE_CODE_TTL_MS = 60 * 1000;

// Short-lived single-use OAuth exchange codes (never raw JWTs in URLs)
const pendingGoogleCodes = new Map();

const parseDurationMs = (value, fallbackMs = 7 * 24 * 60 * 60 * 1000) => {
  if (typeof value === 'number' && Number.isFinite(value)) return value * 1000;
  if (typeof value !== 'string') return fallbackMs;
  const match = value.trim().match(/^(\d+)\s*(ms|s|m|h|d)$/i);
  if (!match) return fallbackMs;
  const amount = parseInt(match[1], 10);
  const unit = match[2].toLowerCase();
  const multipliers = {
    ms: 1,
    s: 1000,
    m: 60 * 1000,
    h: 60 * 60 * 1000,
    d: 24 * 60 * 60 * 1000,
  };
  return amount * (multipliers[unit] || 1000);
};

const normalizeEmail = (email) => String(email || '').trim().toLowerCase();

const generateOtp = () => String(crypto.randomInt(100000, 1000000));

const hashOtp = (email, otp) =>
  hashToken(`otp:${normalizeEmail(email)}:${String(otp || '').trim()}`);

const safeEqualHex = (hexA, hexB) => {
  if (!hexA || !hexB || typeof hexA !== 'string' || typeof hexB !== 'string') return false;
  if (hexA.length !== hexB.length) return false;
  try {
    return crypto.timingSafeEqual(Buffer.from(hexA, 'utf8'), Buffer.from(hexB, 'utf8'));
  } catch {
    return false;
  }
};

const createAuthSession = async (user, { installationId = null, transaction = null } = {}) => {
  const sessionId = crypto.randomUUID();
  const familyId = crypto.randomUUID();
  const refreshTtlMs = parseDurationMs(env.jwt.refreshExpiresIn);
  const expiresAt = new Date(Date.now() + refreshTtlMs);

  const refreshToken = signRefreshToken({
    id: user.id,
    sid: sessionId,
    fid: familyId,
    jti: randomToken(16),
  });
  const tokenHash = hashToken(refreshToken);

  await UserSession.create(
    {
      id: sessionId,
      userId: user.id,
      tokenHash,
      familyId,
      installationId: installationId || null,
      expiresAt,
      revokedAt: null,
      replacedByHash: null,
    },
    transaction ? { transaction } : undefined
  );

  const accessToken = signAccessToken({
    id: user.id,
    role: user.role,
    email: user.email,
    sid: sessionId,
  });

  return {
    user: user.toJSON(),
    accessToken,
    refreshToken,
    expiresIn: env.jwt.expiresIn,
  };
};

// Compatibility helper when caller only wants token pair without DB session
const buildAuthResponse = (user, sessionId = null) => {
  const payload = { id: user.id, role: user.role, email: user.email, ...(sessionId ? { sid: sessionId } : {}) };
  return {
    user: user.toJSON(),
    accessToken: signAccessToken(payload),
    refreshToken: signRefreshToken({ id: user.id, ...(sessionId ? { sid: sessionId } : {}) }),
    expiresIn: env.jwt.expiresIn,
  };
};

const register = async ({ email, password, name, gender, phone, dateOfBirth }) => {
  const normalizedEmail = normalizeEmail(email);

  // Only block if a verified account already exists
  const existing = await User.findOne({ where: { email: normalizedEmail, isVerified: true } });
  if (existing) throw ApiError.conflict('Email already registered.');

  const otp = generateOtp();
  const otpHash = hashOtp(normalizedEmail, otp);
  const now = Date.now();
  const otpExpires = new Date(now + OTP_TTL_MS);
  const resendAvailableAt = new Date(now + OTP_RESEND_COOLDOWN_MS);
  const hashedPassword = await bcrypt.hash(password, env.bcrypt.saltRounds);

  const existingPending = await PendingRegistration.findOne({ where: { email: normalizedEmail } });
  if (existingPending) {
    await existingPending.update({
      name: String(name).trim(),
      hashedPassword,
      gender,
      phone: phone || null,
      dateOfBirth: dateOfBirth || null,
      otpHash,
      otpAttempts: 0,
      otpExpires,
      resendAvailableAt,
    });
  } else {
    await PendingRegistration.create({
      name: String(name).trim(),
      email: normalizedEmail,
      hashedPassword,
      gender,
      phone: phone || null,
      dateOfBirth: dateOfBirth || null,
      otpHash,
      otpAttempts: 0,
      otpExpires,
      resendAvailableAt,
    });
  }

  await emailService.sendOtpEmail(normalizedEmail, name, otp).catch((err) => {
    logger.error(`OTP email failed for ${normalizedEmail}: ${err.message}`);
  });

  return { otpSent: true, email: normalizedEmail };
};

const verifyOtp = async (email, otp, meta = {}) => {
  const normalizedEmail = normalizeEmail(email);
  const pending = await PendingRegistration.findOne({ where: { email: normalizedEmail } });
  if (!pending) {
    throw ApiError.badRequest('No pending registration found. Please register again.');
  }

  const otpExpiresAt = parseDbDate(pending.otpExpires);
  if (!otpExpiresAt || new Date() > otpExpiresAt) {
    await pending.destroy();
    throw ApiError.badRequest('OTP has expired. Please register again.');
  }

  if (pending.otpAttempts >= MAX_OTP_ATTEMPTS) {
    await pending.destroy();
    throw ApiError.tooMany('Too many incorrect OTP attempts. Please register again.');
  }

  const candidateHash = hashOtp(normalizedEmail, otp);
  if (!safeEqualHex(candidateHash, pending.otpHash)) {
    const nextAttempts = pending.otpAttempts + 1;
    if (nextAttempts >= MAX_OTP_ATTEMPTS) {
      await pending.destroy();
      throw ApiError.tooMany('Too many incorrect OTP attempts. Please register again.');
    }
    await pending.update({ otpAttempts: nextAttempts });
    throw ApiError.badRequest('Incorrect OTP. Please try again.');
  }

  const created = await sequelize.transaction(async (t) => {
    const fields = {
      name: pending.name,
      email: pending.email,
      password: pending.hashedPassword,
      gender: pending.gender,
      phone: pending.phone,
      dateOfBirth: pending.dateOfBirth,
      isVerified: true,
      lastLoginAt: new Date(),
    };

    // An older account with this email that was never verified (e.g. from the
    // legacy link-based sign-up) would make User.create fail on the unique email.
    // The person who just proved ownership of the email takes that account over.
    const unverified = await User.findOne({
      where: { email: pending.email, isVerified: false },
      transaction: t,
    });

    let user;
    if (unverified) {
      await unverified.update(
        {
          ...fields,
          verificationToken: null,
          verificationExpires: null,
          otpCode: null,
          otpExpires: null,
          resetToken: null,
          resetExpires: null,
        },
        { transaction: t }
      );
      user = unverified;
    } else {
      user = await User.create(fields, { transaction: t });
    }

    // A taken-over legacy account may already have preferences; a new one never does.
    const prefs = unverified
      ? await UserPreferences.findOne({ where: { userId: user.id }, transaction: t })
      : null;
    if (!prefs) await UserPreferences.create({ userId: user.id }, { transaction: t });
    await pending.destroy({ transaction: t });
    return user;
  });

  const fullUser = await User.findByPk(created.id);
  if (!fullUser) throw ApiError.internal('User created but could not be fetched.');
  return createAuthSession(fullUser, meta);
};

const resendOtp = async (email) => {
  const normalizedEmail = normalizeEmail(email);
  const pending = await PendingRegistration.findOne({ where: { email: normalizedEmail } });
  if (!pending) {
    throw ApiError.badRequest('No pending registration found. Please register again.');
  }

  const resendAt = parseDbDate(pending.resendAvailableAt);
  if (resendAt && new Date() < resendAt) {
    const waitSec = Math.ceil((resendAt.getTime() - Date.now()) / 1000);
    throw ApiError.tooMany(`Please wait ${waitSec}s before requesting a new code.`);
  }

  const otp = generateOtp();
  const now = Date.now();
  await pending.update({
    otpHash: hashOtp(normalizedEmail, otp),
    otpAttempts: 0,
    otpExpires: new Date(now + OTP_TTL_MS),
    resendAvailableAt: new Date(now + OTP_RESEND_COOLDOWN_MS),
  });

  await emailService.sendOtpEmail(normalizedEmail, pending.name, otp);
  return true;
};

const login = async (email, password, meta = {}) => {
  const normalizedEmail = normalizeEmail(email);
  const user = await User.scope('withPassword').findOne({ where: { email: normalizedEmail } });
  if (!user) throw ApiError.unauthorized('Invalid email or password.');
  if (user.status === 'blocked') {
    throw ApiError.forbidden('Account blocked. Contact support.');
  }
  const ok = await user.comparePassword(password);
  if (!ok) throw ApiError.unauthorized('Invalid email or password.');

  user.lastLoginAt = new Date();
  await user.save();

  return createAuthSession(user, meta);
};

const verifyEmail = async (rawToken) => {
  const tokenHash = hashToken(rawToken);
  const user = await User.scope('withPassword').findOne({
    where: {
      verificationToken: tokenHash,
      verificationExpires: { [Op.gt]: new Date() },
    },
  });
  if (!user) throw ApiError.badRequest('Invalid or expired verification token.');

  user.isVerified = true;
  user.verificationToken = null;
  user.verificationExpires = null;
  await user.save();
  return user.toJSON();
};

const resendVerification = async (userId) => {
  const user = await User.scope('withPassword').findByPk(userId);
  if (!user) throw ApiError.notFound('User not found.');
  if (user.isVerified) throw ApiError.badRequest('Email already verified.');

  const verificationToken = randomToken(32);
  user.verificationToken = hashToken(verificationToken);
  user.verificationExpires = new Date(Date.now() + 24 * 60 * 60 * 1000);
  await user.save();

  const verifyUrl = `${env.clientUrl}/verify-email/${verificationToken}`;
  await emailService.sendVerificationEmail(user.email, user.name, verifyUrl);
  return true;
};

const forgotPassword = async (email) => {
  const normalizedEmail = normalizeEmail(email);
  const user = await User.scope('withPassword').findOne({ where: { email: normalizedEmail } });
  if (!user) {
    return { sent: false };
  }

  const otp = generateOtp();
  user.resetToken = hashOtp(normalizedEmail, otp);
  user.resetExpires = new Date(Date.now() + OTP_TTL_MS);
  user.resetAttempts = 0;
  await user.save();

  await emailService.sendOtpEmail(normalizedEmail, user.name, otp).catch((err) => {
    logger.error(`Password reset OTP email failed for ${normalizedEmail}: ${err.message}`);
  });

  return { sent: true };
};

const verifyResetOtp = async (email, otp) => {
  const normalizedEmail = normalizeEmail(email);
  const user = await User.scope('withSecrets').findOne({
    where: {
      email: normalizedEmail,
      resetExpires: { [Op.gt]: new Date() },
    },
  });
  if (!user || !user.resetToken) throw ApiError.badRequest('Invalid or expired OTP.');

  if ((user.resetAttempts || 0) >= MAX_OTP_ATTEMPTS) {
    user.resetToken = null;
    user.resetExpires = null;
    user.resetAttempts = 0;
    await user.save();
    throw ApiError.tooMany('Too many incorrect OTP attempts. Please request a new code.');
  }

  const candidateHash = hashOtp(normalizedEmail, otp);
  if (!safeEqualHex(candidateHash, user.resetToken)) {
    const nextAttempts = (user.resetAttempts || 0) + 1;
    user.resetAttempts = nextAttempts;
    if (nextAttempts >= MAX_OTP_ATTEMPTS) {
      user.resetToken = null;
      user.resetExpires = null;
      user.resetAttempts = 0;
    }
    await user.save();
    if (nextAttempts >= MAX_OTP_ATTEMPTS) {
      throw ApiError.tooMany('Too many incorrect OTP attempts. Please request a new code.');
    }
    throw ApiError.badRequest('Invalid or expired OTP.');
  }

  const resetToken = randomToken(32);
  user.resetToken = hashToken(resetToken);
  user.resetExpires = new Date(Date.now() + OTP_TTL_MS);
  user.resetAttempts = 0;
  await user.save();

  return { resetToken };
};

const resetPassword = async (rawToken, newPassword) => {
  const tokenHash = hashToken(rawToken);
  return sequelize.transaction(async (t) => {
    const user = await User.scope('withPassword').findOne({
      where: {
        resetToken: tokenHash,
        resetExpires: { [Op.gt]: new Date() },
      },
      transaction: t,
      lock: t.LOCK.UPDATE,
    });
    if (!user) throw ApiError.badRequest('Invalid or expired reset token.');

    user.password = newPassword;
    user.resetToken = null;
    user.resetExpires = null;
    user.resetAttempts = 0;
    await user.save({ transaction: t });

    await UserSession.update(
      { revokedAt: new Date() },
      { where: { userId: user.id, revokedAt: null }, transaction: t }
    );
    return true;
  });
};

const refreshAccessToken = async (refreshToken, meta = {}) => {
  try {
    verifyRefreshToken(refreshToken);
  } catch (_) {
    throw ApiError.unauthorized('Invalid or expired refresh token.');
  }

  const tokenHash = hashToken(refreshToken);

  return sequelize.transaction(async (t) => {
    const session = await UserSession.findOne({
      where: { tokenHash },
      transaction: t,
      lock: t.LOCK.UPDATE,
    });

    if (!session) {
      throw ApiError.unauthorized('Session not found or invalid.');
    }

    // Reuse detection: revoked refresh token replayed -> revoke entire family
    if (session.revokedAt !== null) {
      await UserSession.update(
        { revokedAt: new Date() },
        { where: { familyId: session.familyId, revokedAt: null }, transaction: t }
      );
      logger.warn(`Refresh token reuse detected for user ${session.userId}, family ${session.familyId}`);
      throw ApiError.unauthorized('Refresh token reuse detected. Please log in again.');
    }

    const sessionExpiresAt = parseDbDate(session.expiresAt);
    if (!sessionExpiresAt || sessionExpiresAt <= new Date()) {
      await session.update({ revokedAt: new Date() }, { transaction: t });
      throw ApiError.unauthorized('Refresh token expired.');
    }

    const user = await User.findByPk(session.userId, { transaction: t });
    if (!user) throw ApiError.unauthorized('User not found.');
    if (user.status === 'blocked') {
      await UserSession.update(
        { revokedAt: new Date() },
        { where: { userId: user.id, revokedAt: null }, transaction: t }
      );
      throw ApiError.forbidden('Account blocked.');
    }

    const newSessionId = crypto.randomUUID();
    const refreshTtlMs = parseDurationMs(env.jwt.refreshExpiresIn);
    const expiresAt = new Date(Date.now() + refreshTtlMs);
    const newRefreshToken = signRefreshToken({
      id: user.id,
      sid: newSessionId,
      fid: session.familyId,
      jti: randomToken(16),
    });
    const newTokenHash = hashToken(newRefreshToken);

    await session.update(
      { revokedAt: new Date(), replacedByHash: newTokenHash },
      { transaction: t }
    );

    await UserSession.create(
      {
        id: newSessionId,
        userId: user.id,
        tokenHash: newTokenHash,
        familyId: session.familyId,
        installationId: meta.installationId || session.installationId || null,
        expiresAt,
        revokedAt: null,
        replacedByHash: null,
      },
      { transaction: t }
    );

    const accessToken = signAccessToken({
      id: user.id,
      role: user.role,
      email: user.email,
      sid: newSessionId,
    });

    return {
      user: user.toJSON(),
      accessToken,
      refreshToken: newRefreshToken,
      expiresIn: env.jwt.expiresIn,
    };
  });
};

const logoutSession = async (userId, { sessionId = null, refreshToken = null, allDevices = false } = {}) => {
  const now = new Date();
  if (allDevices) {
    await UserSession.update(
      { revokedAt: now },
      { where: { userId, revokedAt: null } }
    );
    return true;
  }

  const orConditions = [];
  if (sessionId) orConditions.push({ id: sessionId });
  if (refreshToken) orConditions.push({ tokenHash: hashToken(refreshToken) });

  if (orConditions.length === 0) return true;

  await UserSession.update(
    { revokedAt: now },
    {
      where: {
        userId,
        revokedAt: null,
        [Op.or]: orConditions,
      },
    }
  );
  return true;
};

const listActiveSessions = async (userId, currentSessionId = null) => {
  const sessions = await UserSession.findAll({
    where: {
      userId,
      revokedAt: null,
      expiresAt: { [Op.gt]: new Date() },
    },
    attributes: ['id', 'installationId', 'expiresAt', 'createdAt', 'updatedAt'],
    order: [['updatedAt', 'DESC']],
  });

  return sessions.map((s) => ({
    id: s.id,
    installationId: s.installationId,
    expiresAt: s.expiresAt,
    createdAt: s.createdAt,
    updatedAt: s.updatedAt,
    isCurrent: Boolean(currentSessionId && s.id === currentSessionId),
  }));
};

const revokeSession = async (userId, sessionId) => {
  const session = await UserSession.findOne({
    where: { id: sessionId, userId, revokedAt: null },
  });
  if (!session) throw ApiError.notFound('Session not found or already revoked.');
  await session.update({ revokedAt: new Date() });
  return true;
};

const changePassword = async (userId, currentPassword, newPassword) => {
  return sequelize.transaction(async (t) => {
    const user = await User.scope('withPassword').findByPk(userId, { transaction: t, lock: t.LOCK.UPDATE });
    if (!user) throw ApiError.notFound('User not found.');
    if (!user.password) {
      throw ApiError.badRequest('This account uses social sign-in and has no local password.');
    }
    const ok = await user.comparePassword(currentPassword);
    if (!ok) throw ApiError.unauthorized('Current password is incorrect.');
    user.password = newPassword;
    await user.save({ transaction: t });

    await UserSession.update(
      { revokedAt: new Date() },
      { where: { userId: user.id, revokedAt: null }, transaction: t }
    );
    return true;
  });
};

const findOrCreateGoogleUser = async ({ googleId, email, name, avatar }) => {
  const normalizedEmail = normalizeEmail(email);
  let user = await User.scope('withPassword').findOne({ where: { googleId } });
  if (user) {
    if (user.status === 'blocked') {
      throw ApiError.forbidden('Account blocked. Contact support.');
    }
    user.lastLoginAt = new Date();
    await user.save();
    return user;
  }

  user = await User.scope('withPassword').findOne({ where: { email: normalizedEmail } });
  if (user) {
    if (user.googleId !== googleId) {
      throw ApiError.conflict(
        'An account with this email already exists. Please log in normally to link your Google account.'
      );
    }
    return user;
  }

  try {
    user = await User.create({
      googleId,
      email: normalizedEmail,
      name,
      profileImage: avatar,
      authProvider: 'google',
      isVerified: true,
    });
    await UserPreferences.create({ userId: user.id });
    return user;
  } catch (err) {
    logger.error(`User.create failed during Google OAuth for ${normalizedEmail}: ${err.message}`);
    throw err;
  }
};

const createGoogleExchangeCode = (userId) => {
  const code = randomToken(32);
  const codeHash = hashToken(code);
  const expiresAt = Date.now() + GOOGLE_CODE_TTL_MS;
  pendingGoogleCodes.set(codeHash, { userId, expiresAt });
  setTimeout(() => pendingGoogleCodes.delete(codeHash), GOOGLE_CODE_TTL_MS).unref?.();
  return code;
};

const exchangeGoogleCode = async (code, meta = {}) => {
  const codeHash = hashToken(code);
  const entry = pendingGoogleCodes.get(codeHash);
  pendingGoogleCodes.delete(codeHash); // Single-use immediately on lookup

  if (!entry || Date.now() > entry.expiresAt) {
    throw ApiError.unauthorized('Invalid or expired Google authorization code.');
  }

  const user = await User.findByPk(entry.userId);
  if (!user) throw ApiError.unauthorized('User not found.');
  if (user.status === 'blocked') throw ApiError.forbidden('Account blocked. Contact support.');

  return createAuthSession(user, meta);
};

module.exports = {
  register,
  login,
  verifyOtp,
  resendOtp,
  verifyEmail,
  resendVerification,
  forgotPassword,
  verifyResetOtp,
  resetPassword,
  refreshAccessToken,
  logoutSession,
  listActiveSessions,
  revokeSession,
  changePassword,
  findOrCreateGoogleUser,
  createGoogleExchangeCode,
  exchangeGoogleCode,
  createAuthSession,
  buildAuthResponse,
  MAX_OTP_ATTEMPTS,
};
