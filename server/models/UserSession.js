'use strict';

const { DataTypes } = require('sequelize');

module.exports = (sequelize) => {
  const UserSession = sequelize.define(
    'UserSession',
    {
      id: {
        type: DataTypes.UUID,
        defaultValue: DataTypes.UUIDV4,
        primaryKey: true,
      },
      userId: {
        type: DataTypes.INTEGER,
        allowNull: false,
        field: 'user_id',
      },
      tokenHash: {
        type: DataTypes.STRING(64),
        allowNull: false,
        unique: true,
        field: 'token_hash',
      },
      familyId: {
        type: DataTypes.STRING(36),
        allowNull: false,
        field: 'family_id',
      },
      installationId: {
        type: DataTypes.STRING(100),
        allowNull: true,
        field: 'installation_id',
      },
      expiresAt: {
        type: DataTypes.DATE,
        allowNull: false,
        field: 'expires_at',
      },
      revokedAt: {
        type: DataTypes.DATE,
        allowNull: true,
        field: 'revoked_at',
      },
      replacedByHash: {
        type: DataTypes.STRING(64),
        allowNull: true,
        field: 'replaced_by_hash',
      },
    },
    {
      tableName: 'user_sessions',
      indexes: [
        { fields: ['user_id'] },
        { fields: ['family_id'] },
        { unique: true, fields: ['token_hash'] },
        { fields: ['expires_at'] },
      ],
    }
  );

  UserSession.associate = (models) => {
    UserSession.belongsTo(models.User, { foreignKey: 'userId', as: 'user' });
    if (models.User) {
      models.User.hasMany(UserSession, { foreignKey: 'userId', as: 'sessions', onDelete: 'CASCADE' });
    }
  };

  return UserSession;
};
