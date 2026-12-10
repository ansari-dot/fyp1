'use strict';

const { verifyAccessToken } = require('../utils/tokens');
const { parseDbDate } = require('../utils/dateUtils');
const { User, UserSession } = require('../models');
const ApiError = require('../utils/ApiError');
const { asyncHandler } = require('../utils/response');

const extractToken = (req) => {
  const header = req.headers.authorization || req.headers.Authorization;
  if (header && header.startsWith('Bearer ')) {
    return header.slice(7).trim();
  }
  return null;
};

const validateActiveSessionIfPresent = async (decoded) => {
  if (!decoded.sid || !UserSession) return true;
  const session = await UserSession.findByPk(decoded.sid);
  const expiresAt = session ? parseDbDate(session.expiresAt) : null;
  if (!session || session.revokedAt !== null || !expiresAt || expiresAt <= new Date()) {
    return false;
  }
  return true;
};

const authenticate = asyncHandler(async (req, _res, next) => {
  const token = extractToken(req);
  if (!token) throw ApiError.unauthorized('Authentication required.');

  let decoded;
  try {
    decoded = verifyAccessToken(token);
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      throw ApiError.unauthorized('Token expired.');
    }
    throw ApiError.unauthorized('Invalid token.');
  }

  const sessionValid = await validateActiveSessionIfPresent(decoded);
  if (!sessionValid) {
    throw ApiError.unauthorized('Session revoked or expired.');
  }

  const user = await User.findByPk(decoded.id);
  if (!user) throw ApiError.unauthorized('User not found.');
  if (user.status === 'blocked') {
    throw ApiError.forbidden('Account blocked. Contact support.');
  }

  req.user = user;
  req.token = token;
  req.sessionId = decoded.sid || null;
  next();
});

const optionalAuth = asyncHandler(async (req, _res, next) => {
  const token = extractToken(req);
  if (!token) return next();
  try {
    const decoded = verifyAccessToken(token);
    const sessionValid = await validateActiveSessionIfPresent(decoded);
    if (!sessionValid) return next();

    const user = await User.findByPk(decoded.id);
    if (user && user.status === 'active') {
      req.user = user;
      req.token = token;
      req.sessionId = decoded.sid || null;
    }
  } catch (_) {
    // Silent on optional auth
  }
  next();
});

module.exports = { authenticate, optionalAuth, extractToken, validateActiveSessionIfPresent };
