'use strict';

const cors = require('cors');
const env = require('../config/env');
const logger = require('../utils/logger');

const isOriginAllowed = (origin) => {
  // Native mobile apps, Postman, and server-to-server calls omit Origin
  if (!origin) return true;

  if (env.corsOrigins.includes(origin)) {
    return true;
  }

  // Allow localhost origins on any port only during local development/test
  if (!env.isProduction) {
    try {
      const { hostname } = new URL(origin);
      if (hostname === 'localhost' || hostname === '127.0.0.1') {
        return true;
      }
    } catch (_) {
      return false;
    }
  }

  logger.warn(`CORS blocked origin: ${origin}`);
  return false;
};

const corsOptions = {
  origin: (origin, callback) => {
    if (isOriginAllowed(origin)) {
      return callback(null, true);
    }
    return callback(null, false);
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With'],
  exposedHeaders: ['Content-Length', 'X-Total-Count'],
  maxAge: 86400,
};

const corsMiddleware = cors(corsOptions);
corsMiddleware.isOriginAllowed = isOriginAllowed;

module.exports = corsMiddleware;
