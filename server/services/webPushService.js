'use strict';

const fs = require('fs');
const path = require('path');
const webpush = require('web-push');
const logger = require('../utils/logger');

const VAPID_FILE = path.join(__dirname, '..', 'config', 'vapid-keys.json');
const SUBS_FILE = path.join(__dirname, '..', 'config', 'webpush-subscriptions.json');

function loadOrCreateVapidKeys() {
  if (process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY) {
    return {
      publicKey: process.env.VAPID_PUBLIC_KEY,
      privateKey: process.env.VAPID_PRIVATE_KEY,
    };
  }
  try {
    if (fs.existsSync(VAPID_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(VAPID_FILE, 'utf8'));
      if (parsed.publicKey && parsed.privateKey) return parsed;
    }
  } catch {
    // Regenerate if unreadable
  }
  const keys = webpush.generateVAPIDKeys();
  try {
    fs.writeFileSync(VAPID_FILE, JSON.stringify(keys, null, 2));
  } catch (err) {
    logger.warn(`[WebPush] Could not persist VAPID keys: ${err.message}`);
  }
  return keys;
}

const vapidKeys = loadOrCreateVapidKeys();
webpush.setVapidDetails(
  process.env.VAPID_SUBJECT || 'mailto:admin@rewearx.local',
  vapidKeys.publicKey,
  vapidKeys.privateKey
);

function loadSubscriptions() {
  try {
    if (fs.existsSync(SUBS_FILE)) {
      return JSON.parse(fs.readFileSync(SUBS_FILE, 'utf8'));
    }
  } catch {
    // Ignore corrupt file
  }
  return {};
}

function saveSubscriptions(subsByUser) {
  try {
    fs.writeFileSync(SUBS_FILE, JSON.stringify(subsByUser, null, 2));
  } catch (err) {
    logger.warn(`[WebPush] Could not persist subscriptions: ${err.message}`);
  }
}

const subsByUser = loadSubscriptions();

function getPublicKey() {
  return vapidKeys.publicKey;
}

function subscribe(userId, subscription) {
  if (!userId || !subscription?.endpoint) return;
  const key = String(userId);
  const existing = subsByUser[key] || [];
  const filtered = existing.filter((s) => s.endpoint !== subscription.endpoint);
  filtered.push(subscription);
  subsByUser[key] = filtered;
  saveSubscriptions(subsByUser);
}

async function sendToUser(userId, payload) {
  const key = String(userId);
  const list = subsByUser[key];
  if (!list || list.length === 0) return;

  const body = JSON.stringify(payload);
  const remaining = [];
  let changed = false;

  for (const sub of list) {
    try {
      await webpush.sendNotification(sub, body);
      remaining.push(sub);
    } catch (err) {
      if (err?.statusCode === 404 || err?.statusCode === 410) {
        changed = true;
      } else {
        remaining.push(sub);
        logger.warn(`[WebPush] Send failed for user ${key}: ${err.message}`);
      }
    }
  }

  if (changed) {
    subsByUser[key] = remaining;
    saveSubscriptions(subsByUser);
  }
}

module.exports = {
  getPublicKey,
  subscribe,
  sendToUser,
};
