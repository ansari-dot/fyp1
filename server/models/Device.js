'use strict';

const { DataTypes } = require('sequelize');

module.exports = (sequelize) => {
  const Device = sequelize.define(
    'Device',
    {
      id: {
        type: DataTypes.INTEGER,
        primaryKey: true,
        autoIncrement: true,
      },
      userId: {
        type: DataTypes.INTEGER,
        allowNull: true,
        field: 'user_id',
      },
      expoPushToken: {
        type: DataTypes.STRING(255),
        allowNull: false,
        unique: true,
        field: 'expo_push_token',
      },
      platform: {
        type: DataTypes.ENUM('android', 'ios', 'web'),
        allowNull: false,
        defaultValue: 'android',
      },
      installationId: {
        type: DataTypes.STRING(100),
        allowNull: false,
        field: 'installation_id',
      },
      isActive: {
        type: DataTypes.BOOLEAN,
        defaultValue: true,
        field: 'is_active',
      },
      allowGeneralNotifications: {
        type: DataTypes.BOOLEAN,
        defaultValue: true,
        field: 'allow_general_notifications',
      },
      accountNotificationsEnabled: {
        type: DataTypes.BOOLEAN,
        defaultValue: true,
        field: 'account_notifications_enabled',
      },
      lastSeenAt: {
        type: DataTypes.DATE,
        defaultValue: DataTypes.NOW,
        field: 'last_seen_at',
      },
    },
    {
      tableName: 'devices',
      timestamps: true,
      indexes: [
        { unique: true, fields: ['expo_push_token'] },
        { fields: ['user_id'] },
        { fields: ['installation_id'] },
        { fields: ['is_active'] },
        { fields: ['platform'] },
      ],
    }
  );

  Device.associate = (models) => {
    Device.belongsTo(models.User, { foreignKey: 'userId', as: 'user' });
    if (models.User) {
      models.User.hasMany(Device, { foreignKey: 'userId', as: 'devices' });
    }
  };

  return Device;
};
