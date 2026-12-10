'use strict';

const cron = require('node-cron');
const axios = require('axios');
const { NotificationDelivery, Device } = require('../models');
const logger = require('../utils/logger');

const EXPO_RECEIPTS_URL = 'https://exp.host/--/api/v2/push/getReceipts';
const RECEIPT_BATCH_SIZE = 300;

class PushReceiptWorker {
  constructor() {
    this.isRunning = false;
  }

  async processPendingReceipts() {
    if (this.isRunning) return;
    this.isRunning = true;

    try {
      if (!NotificationDelivery) return;

      // Find pending deliveries that have a ticketId
      const pendingDeliveries = await NotificationDelivery.findAll({
        where: {
          receiptStatus: 'pending',
        },
        limit: 600,
        attributes: ['id', 'ticketId', 'expoPushToken', 'deviceId', 'retryCount'],
      });

      const validDeliveries = pendingDeliveries.filter((d) => Boolean(d.ticketId));

      if (validDeliveries.length === 0) {
        this.isRunning = false;
        return;
      }

      logger.info(
        `[PushReceiptWorker] Checking receipts for ${validDeliveries.length} pending push deliveries.`
      );

      // Chunk into batches of up to 300
      for (let i = 0; i < validDeliveries.length; i += RECEIPT_BATCH_SIZE) {
        const chunk = validDeliveries.slice(i, i + RECEIPT_BATCH_SIZE);
        const ticketIds = chunk.map((d) => d.ticketId);

        try {
          const headers = {
            'Content-Type': 'application/json',
            Accept: 'application/json',
          };
          if (process.env.EXPO_ACCESS_TOKEN) {
            headers.Authorization = `Bearer ${process.env.EXPO_ACCESS_TOKEN}`;
          }

          const response = await axios.post(
            EXPO_RECEIPTS_URL,
            { ids: ticketIds },
            { headers, timeout: 15000 }
          );

          const receipts = response.data?.data || {};

          for (const delivery of chunk) {
            const receipt = receipts[delivery.ticketId];
            if (!receipt) {
              // Receipt not ready yet, will check next run
              continue;
            }

            if (receipt.status === 'ok') {
              await delivery.update({
                receiptStatus: 'ok',
                checkedAt: new Date(),
              });
            } else if (receipt.status === 'error') {
              const errorCode = receipt.details?.error || 'UNKNOWN';
              const errorMessage = receipt.message || null;

              await delivery.update({
                receiptStatus: 'error',
                errorCode,
                errorMessage,
                checkedAt: new Date(),
              });

              if (errorCode === 'DeviceNotRegistered' && Device) {
                logger.warn(
                  `[PushReceiptWorker] Deactivating permanently unregistered token from receipt: ${delivery.expoPushToken}`
                );
                await Device.update(
                  { isActive: false },
                  { where: { expoPushToken: delivery.expoPushToken } }
                );
              } else if (
                ['MessageRateExceeded', 'MismatchSenderId'].includes(errorCode) === false &&
                Number(delivery.retryCount || 0) < 3
              ) {
                await delivery.update({ retryCount: Number(delivery.retryCount || 0) + 1 });
              }
            }
          }
        } catch (apiErr) {
          logger.error(
            `[PushReceiptWorker] Failed to query Expo receipts API: ${apiErr.message}`
          );
        }
      }
    } catch (err) {
      if (err.name === 'SequelizeDatabaseError' && err.message.includes("doesn't exist")) {
        logger.warn('[PushReceiptWorker] notification_deliveries table pending creation in database.');
      } else {
        logger.error(`[PushReceiptWorker] Error in receipt job: ${err.message}`);
      }
    } finally {
      this.isRunning = false;
    }
  }

  start() {
    // Run every 15 minutes
    cron.schedule('*/15 * * * *', () => {
      this.processPendingReceipts();
    });
    logger.info('[PushReceiptWorker] Scheduled push receipt background worker.');
  }
}

const workerInstance = new PushReceiptWorker();

module.exports = {
  pushReceiptWorker: workerInstance,
  processPendingReceipts: () => workerInstance.processPendingReceipts(),
};
