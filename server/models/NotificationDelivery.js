'use strict';

const { DataTypes } = require('sequelize');

module.exports = (sequelize) => {
  const NotificationDelivery = sequelize.define(
    'NotificationDelivery',
    {
      id: {
        type: DataTypes.INTEGER,
        primaryKey: true,
        autoIncrement: true,
      },
      notificationId: {
        type: DataTypes.INTEGER,
        allowNull: true,
        field: 'notification_id',
      },
      deviceId: {
        type: DataTypes.INTEGER,
        allowNull: true,
        field: 'device_id',
      },
      expoPushToken: {
        type: DataTypes.STRING(255),
        allowNull: false,
        field: 'expo_push_token',
      },
      ticketId: {
        type: DataTypes.STRING(100),
        allowNull: true,
        field: 'ticket_id',
      },
      ticketStatus: {
        type: DataTypes.ENUM('ok', 'error'),
        defaultValue: 'ok',
        field: 'ticket_status',
      },
      receiptStatus: {
        type: DataTypes.ENUM('pending', 'ok', 'error'),
        defaultValue: 'pending',
        field: 'receipt_status',
      },
      errorCode: {
        type: DataTypes.STRING(100),
        allowNull: true,
        field: 'error_code',
      },
      errorMessage: {
        type: DataTypes.TEXT,
        allowNull: true,
        field: 'error_message',
      },
      retryCount: {
        type: DataTypes.INTEGER,
        defaultValue: 0,
        field: 'retry_count',
      },
      sentAt: {
        type: DataTypes.DATE,
        defaultValue: DataTypes.NOW,
        field: 'sent_at',
      },
      checkedAt: {
        type: DataTypes.DATE,
        allowNull: true,
        field: 'checked_at',
      },
    },
    {
      tableName: 'notification_deliveries',
      timestamps: true,
      indexes: [
        { fields: ['ticket_id'] },
        { fields: ['receipt_status'] },
        { fields: ['device_id'] },
        { fields: ['expo_push_token'] },
      ],
    }
  );

  NotificationDelivery.associate = (models) => {
    if (models.Notification) {
      NotificationDelivery.belongsTo(models.Notification, {
        foreignKey: 'notificationId',
        as: 'notification',
      });
    }
    if (models.Device) {
      NotificationDelivery.belongsTo(models.Device, {
        foreignKey: 'deviceId',
        as: 'device',
      });
    }
  };

  return NotificationDelivery;
};
