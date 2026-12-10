'use strict';

const logger = require('../utils/logger');

const SENSITIVE_KEY_PATTERN = /(password|token|otp|secret|code)/i;

const sanitize = (obj) => {
  if (!obj || typeof obj !== 'object') return obj;
  if (Array.isArray(obj)) return obj.map(sanitize);

  const clone = {};
  for (const [k, v] of Object.entries(obj)) {
    if (SENSITIVE_KEY_PATTERN.test(k)) {
      clone[k] = '[REDACTED]';
    } else if (v && typeof v === 'object') {
      clone[k] = sanitize(v);
    } else {
      clone[k] = v;
    }
  }
  return clone;
};

const auditAdminAction = (req, _res, next) => {
  const action = `${req.method} ${req.originalUrl}`;
  logger.info('ADMIN_ACTION', {
    adminId: req.user?.id,
    adminEmail: req.user?.email,
    action,
    body: sanitize(req.body),
    params: req.params,
    ip: req.ip,
    timestamp: new Date().toISOString(),
  });
  next();
};

module.exports = { auditAdminAction, sanitize };
