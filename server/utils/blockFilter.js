'use strict';

const { Op } = require('sequelize');
const { BlockedUser } = require('../models');

/**
 * Returns an array of user IDs that have a block relationship with `userId`
 * in either direction (users blocked by `userId` or users who blocked `userId`).
 */
const getBlockedPeerIds = async (userId) => {
  if (!userId) return [];
  try {
    const rows = await BlockedUser.findAll({
      where: {
        [Op.or]: [{ blockerId: userId }, { blockedId: userId }],
      },
      attributes: ['blockerId', 'blockedId'],
      raw: true,
    });
    const peers = new Set();
    for (const row of rows) {
      if (row.blockerId !== userId) peers.add(row.blockerId);
      if (row.blockedId !== userId) peers.add(row.blockedId);
    }
    return Array.from(peers);
  } catch {
    return [];
  }
};

/**
 * Checks whether either user has blocked the other.
 */
const areUsersBlocked = async (userIdA, userIdB) => {
  if (!userIdA || !userIdB || userIdA === userIdB) return false;
  try {
    const existing = await BlockedUser.findOne({
      where: {
        [Op.or]: [
          { blockerId: userIdA, blockedId: userIdB },
          { blockerId: userIdB, blockedId: userIdA },
        ],
      },
      attributes: ['id'],
      raw: true,
    });
    return Boolean(existing);
  } catch {
    return false;
  }
};

module.exports = { getBlockedPeerIds, areUsersBlocked };
