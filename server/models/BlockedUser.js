'use strict';

const { DataTypes } = require('sequelize');

module.exports = (sequelize) => {
  const BlockedUser = sequelize.define(
    'BlockedUser',
    {
      id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
      blockerId: { type: DataTypes.INTEGER, allowNull: false, field: 'blocker_id' },
      blockedId: { type: DataTypes.INTEGER, allowNull: false, field: 'blocked_id' },
      reason: { type: DataTypes.STRING(255), allowNull: true },
    },
    {
      tableName: 'blocked_users',
      indexes: [
        { unique: true, fields: ['blocker_id', 'blocked_id'], name: 'blocked_users_pair_unique' },
        { fields: ['blocked_id'], name: 'blocked_users_blocked_idx' },
      ],
    }
  );

  BlockedUser.associate = (models) => {
    BlockedUser.belongsTo(models.User, { foreignKey: 'blockerId', as: 'blocker' });
    BlockedUser.belongsTo(models.User, { foreignKey: 'blockedId', as: 'blocked' });
  };

  return BlockedUser;
};
