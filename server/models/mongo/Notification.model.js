'use strict';

/**
 * MongoDB Mongoose Schema for Notifications.
 * Provided for MongoDB environments as requested in project specifications.
 */
let mongoose;
try {
  mongoose = require('mongoose');
} catch {
  mongoose = null;
}

const NotificationSchema = mongoose
  ? new mongoose.Schema(
      {
        userId: {
          type: mongoose.Schema.Types.ObjectId,
          ref: 'User',
          required: true,
          index: true,
        },
        type: {
          type: String,
          required: true,
          index: true,
        },
        title: {
          type: String,
          required: true,
          maxlength: 150,
        },
        message: {
          type: String,
          required: true,
        },
        data: {
          type: mongoose.Schema.Types.Mixed,
          default: null,
        },
        isRead: {
          type: Boolean,
          default: false,
          index: true,
        },
        readAt: {
          type: Date,
          default: null,
        },
      },
      { timestamps: true }
    )
  : null;

module.exports = mongoose ? mongoose.model('Notification', NotificationSchema) : null;
