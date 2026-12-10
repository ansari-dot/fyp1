'use strict';

/**
 * MongoDB Mongoose Schema for Device Registration.
 * Provided for MongoDB environments as requested in project specifications.
 */
let mongoose;
try {
  mongoose = require('mongoose');
} catch {
  mongoose = null;
}

const DeviceSchema = mongoose
  ? new mongoose.Schema(
      {
        userId: {
          type: mongoose.Schema.Types.ObjectId,
          ref: 'User',
          default: null,
          index: true,
        },
        expoPushToken: {
          type: String,
          required: true,
          unique: true,
          trim: true,
        },
        platform: {
          type: String,
          enum: ['android', 'ios', 'web'],
          default: 'android',
          required: true,
        },
        installationId: {
          type: String,
          required: true,
          index: true,
        },
        isActive: {
          type: Boolean,
          default: true,
          index: true,
        },
        allowGeneralNotifications: {
          type: Boolean,
          default: true,
        },
        accountNotificationsEnabled: {
          type: Boolean,
          default: true,
        },
        lastSeenAt: {
          type: Date,
          default: Date.now,
        },
      },
      { timestamps: true }
    )
  : null;

module.exports = mongoose ? mongoose.model('Device', DeviceSchema) : null;
