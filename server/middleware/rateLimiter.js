'use strict';

const rateLimit = require('express-rate-limit');
const env = require('../config/env');

const shouldSkipLimiter = () => {
  if (process.env.ENABLE_RATE_LIMIT_TEST === 'true') {
    return false;
  }
  // Temporarily disable IP rate limiting across all endpoints
  return true;
};

const standardLimiter = rateLimit({
  windowMs: env.rateLimit.windowMs,
  max: env.rateLimit.max,
  standardHeaders: true,
  legacyHeaders: false,
  skip: shouldSkipLimiter,
  message: {
    success: false,
    message: 'Too many requests. Please try again later.',
  },
});

const authLimiter = rateLimit({
  windowMs: env.rateLimit.windowMs,
  max: env.rateLimit.authMax,
  standardHeaders: true,
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  skip: shouldSkipLimiter,
  message: {
    success: false,
    message: 'Too many authentication attempts. Please try again in 15 minutes.',
  },
});

const strictLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  skip: shouldSkipLimiter,
  message: {
    success: false,
    message: 'Rate limit exceeded for this action.',
  },
});

module.exports = { standardLimiter, authLimiter, strictLimiter };
