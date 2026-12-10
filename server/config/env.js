'use strict';

const crypto = require('crypto');
require('dotenv').config();

const required = (key, fallback = undefined) => {
  const value = process.env[key];
  if (value === undefined || value === '') {
    if (fallback !== undefined) return fallback;
    return undefined;
  }
  return value;
};

const PLACEHOLDER_PATTERNS = [
  'change_me',
  'replace_this',
  'your_',
  'example',
  'default_secret',
];

const isWeakOrPlaceholderSecret = (value) => {
  if (!value || typeof value !== 'string') return true;
  const trimmed = value.trim();
  if (trimmed.length < 32) return true;
  const lower = trimmed.toLowerCase();
  return PLACEHOLDER_PATTERNS.some((pattern) => lower.includes(pattern));
};

const nodeEnv = required('NODE_ENV', 'development');
const isProduction = nodeEnv === 'production';
const isDevelopment = nodeEnv === 'development';
const isTest = nodeEnv === 'test';
const port = parseInt(required('PORT', '5000'), 10);
const apiVersion = required('API_VERSION', 'v1');

const resolveJwtSecrets = () => {
  let accessSecret = required('JWT_SECRET');
  let refreshSecret = required('JWT_REFRESH_SECRET');

  if (isProduction) {
    if (isWeakOrPlaceholderSecret(accessSecret)) {
      throw new Error(
        'FATAL: JWT_SECRET must be set to a strong random value (min 32 chars, non-placeholder) in production.'
      );
    }
    if (isWeakOrPlaceholderSecret(refreshSecret)) {
      throw new Error(
        'FATAL: JWT_REFRESH_SECRET must be set to a strong random value (min 32 chars, non-placeholder) in production.'
      );
    }
    if (accessSecret === refreshSecret) {
      throw new Error('FATAL: JWT_SECRET and JWT_REFRESH_SECRET must be distinct in production.');
    }
  } else {
    if (!accessSecret) {
      accessSecret = crypto.randomBytes(32).toString('hex');
      if (!isTest) {
        console.warn('[ENV] JWT_SECRET not set; using ephemeral per-process secret for local runtime.');
      }
    } else if (!isTest && isWeakOrPlaceholderSecret(accessSecret)) {
      console.warn(
        '[ENV SECURITY WARNING] JWT_SECRET appears to be a placeholder or <32 chars. Rotate it in server/.env.'
      );
    }

    if (!refreshSecret) {
      refreshSecret = crypto.randomBytes(32).toString('hex');
      if (!isTest) {
        console.warn('[ENV] JWT_REFRESH_SECRET not set; using ephemeral per-process secret for local runtime.');
      }
    } else if (!isTest && isWeakOrPlaceholderSecret(refreshSecret)) {
      console.warn(
        '[ENV SECURITY WARNING] JWT_REFRESH_SECRET appears to be a placeholder or <32 chars. Rotate it in server/.env.'
      );
    }
  }

  return { accessSecret, refreshSecret };
};

const { accessSecret, refreshSecret } = resolveJwtSecrets();

const rawCorsOrigins = (required('CORS_ORIGINS', '') || '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

if (isProduction && rawCorsOrigins.includes('*')) {
  throw new Error('FATAL: Wildcard "*" CORS_ORIGINS is not permitted in production.');
}

const clientUrl = required('CLIENT_URL', 'http://localhost:5173');
const adminUrl = required('ADMIN_URL', 'http://localhost:5174');

const corsOrigins = Array.from(
  new Set([
    ...rawCorsOrigins.filter((o) => o !== '*'),
    ...(clientUrl ? [clientUrl] : []),
    ...(adminUrl ? [adminUrl] : []),
    ...(isDevelopment
      ? [
          'http://localhost:3000',
          'http://localhost:3001',
          'http://localhost:5173',
          'http://localhost:5174',
          'http://localhost:8081',
        ]
      : []),
  ])
);

const dbConfig = (() => {
  const rawDialect = (required('DB_DIALECT', 'mysql') || 'mysql').toLowerCase();
  const dialect = rawDialect === 'mysql80' || rawDialect === 'mariadb' ? 'mysql' : rawDialect;
  const dbName = required('DB_NAME', 'rewearx');
  const dbUser = required('DB_USER', 'root');
  if (isProduction && (!dbName || !dbUser)) {
    throw new Error('FATAL: DB_NAME and DB_USER must be configured in production.');
  }
  return {
    host: required('DB_HOST', 'localhost'),
    port: parseInt(required('DB_PORT', '3306'), 10),
    name: dbName,
    user: dbUser,
    password: required('DB_PASSWORD', ''),
    dialect,
  };
})();

const saltRounds = Math.max(10, parseInt(required('BCRYPT_SALT_ROUNDS', '12'), 10) || 12);

const env = {
  nodeEnv,
  port,
  apiVersion,

  clientUrl,
  adminUrl,
  corsOrigins,

  db: dbConfig,

  jwt: {
    secret: accessSecret,
    expiresIn: required('JWT_EXPIRES_IN', '15m'),
    refreshSecret,
    refreshExpiresIn: required('JWT_REFRESH_EXPIRES_IN', '7d'),
  },

  google: {
    clientId: required('GOOGLE_CLIENT_ID', ''),
    clientSecret: required('GOOGLE_CLIENT_SECRET', ''),
    callbackUrl: required(
      'GOOGLE_CALLBACK_URL',
      `http://localhost:${port}/api/${apiVersion}/auth/google/callback`
    ),
  },

  bcrypt: {
    saltRounds,
  },

  cloudinary: {
    cloudName: required('CLOUDINARY_CLOUD_NAME', ''),
    apiKey: required('CLOUDINARY_API_KEY', ''),
    apiSecret: required('CLOUDINARY_API_SECRET', ''),
    folder: required('CLOUDINARY_FOLDER', 'rewearx'),
  },

  email: {
    service: required('EMAIL_SERVICE', 'gmail'),
    host: required('EMAIL_HOST', 'smtp.gmail.com'),
    port: parseInt(required('EMAIL_PORT', '465'), 10),
    secure: required('EMAIL_SECURE', 'true') === 'true',
    user: process.env.EMAIL_USER || process.env.GMAIL_USER || process.env.GOOGLE_EMAIL || '',
    password:
      process.env.EMAIL_PASSWORD ||
      process.env.GMAIL_PASS ||
      process.env.GMAIL_APP_PASSWORD ||
      process.env.GOOGLE_APP_PASSWORD ||
      '',
    from: required('EMAIL_FROM', 'ReWearX <0349ansari@gmail.com>'),
  },

  rateLimit: {
    windowMs: parseInt(required('RATE_LIMIT_WINDOW_MS', '900000'), 10),
    max: parseInt(required('RATE_LIMIT_MAX', '100'), 10),
    authMax: parseInt(required('AUTH_RATE_LIMIT_MAX', '10'), 10),
    skipInDev: isDevelopment && process.env.SKIP_RATE_LIMIT === 'true',
  },

  upload: {
    maxFileSizeMb: parseInt(required('MAX_FILE_SIZE_MB', '5'), 10),
    maxImagesPerItem: parseInt(required('MAX_IMAGES_PER_ITEM', '5'), 10),
  },

  fastapi: {
    url: required('FASTAPI_URL', 'http://localhost:8000'),
    timeoutMs: parseInt(required('FASTAPI_TIMEOUT_MS', '10000'), 10),
  },

  aiService: {
    url: required('AI_SERVICE_URL', 'http://localhost:5000'),
  },

  aiEngine: {
    url: required('AI_ENGINE_URL', 'http://127.0.0.1:8090'),
    apiKey: process.env.AI_API_KEY || '',
    timeoutMs: parseInt(required('AI_ENGINE_TIMEOUT_MS', '30000'), 10),
  },

  isProduction,
  isDevelopment,
  isTest,
  isWeakOrPlaceholderSecret,
};

module.exports = env;
