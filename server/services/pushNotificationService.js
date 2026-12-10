'use strict';

const axios = require('axios');
const { Device, NotificationDelivery, User, sequelize } = require('../models');
const logger = require('../utils/logger');

const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';
const EXPO_BATCH_SIZE = 100;

class PushNotificationService {
  constructor() {
    this.accessToken = process.env.EXPO_ACCESS_TOKEN || null;
  }

  /**
   * Validates if a token has the expected Expo push token syntax.
   */
  isValidExpoPushToken(token) {
    if (typeof token !== 'string') return false;
    return (
      token.startsWith('ExponentPushToken[') ||
      token.startsWith('ExpoPushToken[')
    );
  }

  /**
   * Split array into smaller chunks.
   */
  chunkArray(array, size) {
    const chunks = [];
    for (let i = 0; i < array.length; i += size) {
      chunks.push(array.slice(i, i + size));
    }
    return chunks;
  }

  isRetryableExpoError(err) {
    const status = err?.response?.status;
    if (status === 429 || (status >= 500 && status <= 599)) return true;
    const code = String(err?.code || '');
    return ['ECONNRESET', 'ETIMEDOUT', 'EAI_AGAIN', 'ENOTFOUND', 'ECONNABORTED'].includes(code);
  }

  /**
   * Low-level method: send raw messages to Expo Push API.
   * Handles batching up to 100 messages per HTTP request, deduplication, and retries.
   */
  async sendPushMessages(messages, notificationId = null, options = {}) {
    if (!messages || messages.length === 0) return [];

    const validMessages = messages.filter((m) =>
      this.isValidExpoPushToken(m.to)
    );

    if (validMessages.length === 0) {
      logger.warn('[PushService] No valid Expo push tokens found in batch.');
      return [];
    }

    // Duplicate delivery prevention when notificationId is associated
    let targetMessages = validMessages;
    if (notificationId && NotificationDelivery) {
      const existing = await NotificationDelivery.findAll({
        where: {
          notificationId,
          expoPushToken: validMessages.map((m) => m.to),
          ticketStatus: 'ok',
        },
        attributes: ['expoPushToken'],
      }).catch(() => []);

      if (existing.length > 0) {
        const alreadySent = new Set(existing.map((e) => e.expoPushToken));
        targetMessages = validMessages.filter((m) => !alreadySent.has(m.to));
      }
    }

    if (targetMessages.length === 0) {
      logger.info(`[PushService] Duplicate delivery skipped for notification ${notificationId}.`);
      return [];
    }

    const chunks = this.chunkArray(targetMessages, EXPO_BATCH_SIZE);
    const allTickets = [];
    const maxAttempts = Number(options.maxAttempts || 3);
    const baseDelayMs = Number(options.retryDelayMs ?? 300);

    const headers = {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      'Accept-Encoding': 'gzip, deflate',
    };

    if (this.accessToken) {
      headers.Authorization = `Bearer ${this.accessToken}`;
    }

    for (const chunk of chunks) {
      let attempt = 0;
      let sent = false;
      let lastErr = null;

      while (attempt < maxAttempts && !sent) {
        attempt += 1;
        try {
          const response = await axios.post(EXPO_PUSH_URL, chunk, {
            headers,
            timeout: 10000,
          });

          const data = response.data?.data || [];
          allTickets.push(...data);
          await this.recordTickets(chunk, data, notificationId, attempt - 1);
          sent = true;
        } catch (err) {
          lastErr = err;
          if (attempt < maxAttempts && this.isRetryableExpoError(err)) {
            if (baseDelayMs > 0) {
              await new Promise((r) => setTimeout(r, baseDelayMs * attempt));
            }
            continue;
          }
          break;
        }
      }

      if (!sent && lastErr) {
        logger.error(
          `[PushService] Failed to send push chunk to Expo after ${attempt} attempt(s): ${lastErr.message}`
        );
        const errorCode = lastErr.response?.status
          ? `HTTP_${lastErr.response.status}`
          : String(lastErr.code || 'EXPO_REQUEST_ERROR');
        const fallbackTickets = chunk.map(() => ({
          status: 'error',
          message: lastErr.message,
          details: { error: errorCode },
        }));
        allTickets.push(...fallbackTickets);
        await this.recordTickets(chunk, fallbackTickets, notificationId, Math.max(0, attempt - 1));
      }
    }

    return allTickets;
  }

  /**
   * Records push tickets in NotificationDelivery table and handles immediate DeviceNotRegistered
   */
  async recordTickets(messages, tickets, notificationId = null, retryCount = 0) {
    for (let i = 0; i < messages.length; i++) {
      const msg = messages[i];
      const ticket = tickets[i] || {};
      const token = msg.to;

      try {
        // Find device id if available
        let device = null;
        if (Device) {
          device = await Device.findOne({
            where: { expoPushToken: token },
            attributes: ['id', 'isActive'],
          });
        }

        const isOk = ticket.status === 'ok';
        const ticketId = isOk ? ticket.id : null;
        const errorCode = !isOk ? ticket.details?.error || 'UNKNOWN' : null;
        const errorMessage = !isOk ? ticket.message || null : null;

        if (NotificationDelivery) {
          await NotificationDelivery.create({
            notificationId,
            deviceId: device?.id || null,
            expoPushToken: token,
            ticketId,
            ticketStatus: isOk ? 'ok' : 'error',
            receiptStatus: isOk ? 'pending' : 'error',
            errorCode,
            errorMessage,
            retryCount,
            sentAt: new Date(),
          });
        }

        // Deactivate token immediately if unregistered
        if (errorCode === 'DeviceNotRegistered' && device && Device) {
          logger.warn(
            `[PushService] Deactivating unregistered device token: ${token}`
          );
          await Device.update(
            { isActive: false },
            { where: { expoPushToken: token } }
          );
        }
      } catch (dbErr) {
        logger.error(
          `[PushService] Error saving delivery ticket record: ${dbErr.message}`
        );
      }
    }
  }

  /**
   * Builds an individual Expo Push message payload.
   */
  buildMessage(token, { title, body, data = {}, sound = 'default', channelId = 'default', priority = 'high' }) {
    return {
      to: token,
      title,
      body,
      data: {
        ...data,
        receivedAt: new Date().toISOString(),
      },
      sound,
      priority,
      channelId,
      _displayInForeground: true,
    };
  }

  /**
   * Sends notification to a specific device by token.
   */
  async sendToDevice(expoPushToken, payload, notificationId = null) {
    if (!this.isValidExpoPushToken(expoPushToken)) {
      throw new Error(`Invalid Expo push token: ${expoPushToken}`);
    }
    const message = this.buildMessage(expoPushToken, payload);
    return this.sendPushMessages([message], notificationId);
  }

  /**
   * Sends private, account-specific notification to all active devices of a user.
   * Only targets devices with accountNotificationsEnabled: true.
   */
  async sendToUser(userId, payload, notificationId = null) {
    if (!Device) return [];

    const devices = await Device.findAll({
      where: {
        userId,
        isActive: true,
        accountNotificationsEnabled: true,
      },
      attributes: ['expoPushToken', 'platform'],
    });

    if (devices.length === 0) {
      logger.info(`[PushService] No active devices for user ${userId}`);
      return [];
    }

    const messages = devices.map((d) =>
      this.buildMessage(d.expoPushToken, {
        ...payload,
        channelId: payload.channelId || 'account-updates',
      })
    );

    return this.sendPushMessages(messages, notificationId);
  }

  /**
   * Sends to multiple users.
   */
  async sendToUsers(userIds, payload, notificationId = null) {
    if (!Device || !userIds || userIds.length === 0) return [];

    const devices = await Device.findAll({
      where: {
        userId: userIds,
        isActive: true,
        accountNotificationsEnabled: true,
      },
      attributes: ['expoPushToken'],
    });

    const messages = devices.map((d) =>
      this.buildMessage(d.expoPushToken, payload)
    );

    return this.sendPushMessages(messages, notificationId);
  }

  /**
   * Sends notification to all users matching a specific role (e.g. 'admin' or 'user').
   */
  async sendToRole(role, payload, notificationId = null) {
    if (!Device || !User) return [];

    const devices = await Device.findAll({
      include: [
        {
          model: User,
          as: 'user',
          where: { role, status: 'active' },
          attributes: ['id', 'role'],
        },
      ],
      where: {
        isActive: true,
        accountNotificationsEnabled: true,
      },
      attributes: ['expoPushToken'],
    });

    const messages = devices.map((d) =>
      this.buildMessage(d.expoPushToken, payload)
    );

    return this.sendPushMessages(messages, notificationId);
  }

  /**
   * Broadcasts a general announcement to ALL active opted-in devices,
   * including LOGGED-OUT guest devices!
   */
  async sendGeneral(payload, notificationId = null) {
    if (!Device) return [];

    const devices = await Device.findAll({
      where: {
        isActive: true,
        allowGeneralNotifications: true,
      },
      attributes: ['expoPushToken'],
    });

    logger.info(
      `[PushService] Broadcasting general push notification to ${devices.length} devices.`
    );

    const messages = devices.map((d) =>
      this.buildMessage(d.expoPushToken, {
        ...payload,
        channelId: 'general-announcements',
      })
    );

    return this.sendPushMessages(messages, notificationId);
  }
}

module.exports = new PushNotificationService();
