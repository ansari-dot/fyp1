'use strict';

const { DataTypes } = require('sequelize');

module.exports = (sequelize) => {
  const PendingRegistration = sequelize.define(
    'PendingRegistration',
    {
      id: {
        type: DataTypes.INTEGER,
        primaryKey: true,
        autoIncrement: true,
      },
      email: {
        type: DataTypes.STRING(100),
        allowNull: false,
        unique: true,
      },
      name: {
        type: DataTypes.STRING(100),
        allowNull: false,
      },
      hashedPassword: {
        type: DataTypes.STRING(255),
        allowNull: false,
        field: 'hashed_password',
      },
      gender: {
        type: DataTypes.ENUM('male', 'female', 'other'),
        allowNull: false,
      },
      phone: {
        type: DataTypes.STRING(20),
        allowNull: true,
      },
      dateOfBirth: {
        type: DataTypes.DATEONLY,
        allowNull: true,
        field: 'date_of_birth',
      },
      otpHash: {
        type: DataTypes.STRING(64),
        allowNull: false,
        field: 'otp_hash',
      },
      otpAttempts: {
        type: DataTypes.INTEGER,
        allowNull: false,
        defaultValue: 0,
        field: 'otp_attempts',
      },
      otpExpires: {
        type: DataTypes.DATE,
        allowNull: false,
        field: 'otp_expires',
      },
      resendAvailableAt: {
        type: DataTypes.DATE,
        allowNull: false,
        field: 'resend_available_at',
      },
    },
    {
      tableName: 'pending_registrations',
      indexes: [
        { unique: true, fields: ['email'] },
        { fields: ['otp_expires'] },
      ],
    }
  );

  return PendingRegistration;
};
