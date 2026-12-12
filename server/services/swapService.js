'use strict';

const { Op } = require('sequelize');
const {
  SwapRequest,
  ClothingItem,
  Conversation,
  User,
  ClothingImage,
  Review,
  sequelize,
} = require('../models');
const ApiError = require('../utils/ApiError');
const notificationService = require('./notificationService');
const emailService = require('./emailService');
const { areUsersBlocked } = require('../utils/blockFilter');
const logger = require('../utils/logger');
const { NOTIFICATION_TYPES } = notificationService;

const includeForSwap = [
  { model: User, as: 'sender', attributes: ['id', 'name', 'profileImage'] },
  { model: User, as: 'receiver', attributes: ['id', 'name', 'profileImage'] },
  {
    model: ClothingItem,
    as: 'senderItem',
    include: [{ model: ClothingImage, as: 'images' }],
  },
  {
    model: ClothingItem,
    as: 'receiverItem',
    include: [{ model: ClothingImage, as: 'images' }],
  },
  { model: Conversation, as: 'conversation' },
  { model: Review, as: 'reviews' },
];

const createSwapRequest = async (senderId, { receiverId, senderItemId, receiverItemId, message }) => {
  if (senderId === receiverId) {
    throw ApiError.badRequest('You cannot swap with yourself.');
  }

  if (await areUsersBlocked(senderId, receiverId)) {
    throw ApiError.forbidden('You cannot create a swap request with this user.');
  }

  const { swap, senderItem, receiverItem } = await sequelize.transaction(async (t) => {
    // Deterministic lock ordering by item ID avoids deadlocks on concurrent swap proposals
    const orderedIds = Array.from(new Set([senderItemId, receiverItemId])).sort((a, b) => a - b);
    const lockedItems = await ClothingItem.findAll({
      where: { id: { [Op.in]: orderedIds } },
      transaction: t,
      lock: t.LOCK.UPDATE,
    });

    const senderItemRow = lockedItems.find((i) => i.id === senderItemId);
    const receiverItemRow = lockedItems.find((i) => i.id === receiverItemId);

    if (!senderItemRow) throw ApiError.notFound('Your offered item not found.');
    if (!receiverItemRow) throw ApiError.notFound('Requested item not found.');
    if (senderItemRow.userId !== senderId) {
      throw ApiError.forbidden('You can only offer items you own.');
    }
    if (receiverItemRow.userId !== receiverId) {
      throw ApiError.badRequest('Receiver does not own the requested item.');
    }
    if (!senderItemRow.isAvailable || senderItemRow.status !== 'available' || !receiverItemRow.isAvailable || receiverItemRow.status !== 'available') {
      throw ApiError.badRequest('One of the items is no longer available.');
    }

    const existing = await SwapRequest.findOne({
      where: {
        senderId,
        receiverId,
        senderItemId,
        receiverItemId,
        status: { [Op.in]: ['pending', 'accepted'] },
      },
      transaction: t,
      lock: t.LOCK.UPDATE,
    });
    if (existing) {
      throw ApiError.conflict('A pending/accepted swap already exists for these items.');
    }

    const createdSwap = await SwapRequest.create(
      {
        senderId,
        receiverId,
        senderItemId,
        receiverItemId,
        message: message || null,
        status: 'pending',
      },
      { transaction: t }
    );

    return { swap: createdSwap, senderItem: senderItemRow, receiverItem: receiverItemRow };
  });

  // Notify receiver via in-app notification & email
  const [sender, receiver] = await Promise.all([
    User.findByPk(senderId),
    User.findByPk(receiverId),
  ]);

  await notificationService.createNotification(
    receiverId,
    NOTIFICATION_TYPES.SWAP_REQUEST,
    'New swap request',
    `${sender.name} wants to swap "${senderItem.title}" for your "${receiverItem.title}".`,
    { swapId: swap.id, senderId, senderItemId, receiverItemId }
  );

  if (receiver && receiver.email) {
    emailService
      .sendSwapRequestEmail(
        receiver.email,
        receiver.name,
        sender.name,
        senderItem.title,
        receiverItem.title,
        message,
        swap.id
      )
      .catch((err) => logger.error(`Failed to send swap request email to ${receiver.email}: ${err.message}`));
  }

  return getSwapById(swap.id);
};

const getSwapById = async (swapId) => {
  const swap = await SwapRequest.findByPk(swapId, { include: includeForSwap });
  if (!swap) throw ApiError.notFound('Swap not found.');
  return swap;
};

const emitSwapUpdated = (swap) => {
  const io = notificationService.getIO();
  if (!io || !swap) return;
  const payload = {
    swapId: swap.id,
    status: swap.status,
    senderId: swap.senderId,
    receiverId: swap.receiverId,
    senderConfirmedAt: swap.senderConfirmedAt || null,
    receiverConfirmedAt: swap.receiverConfirmedAt || null,
  };
  io.to(`user:${swap.senderId}`).emit('swap-request-updated', payload);
  io.to(`user:${swap.receiverId}`).emit('swap-request-updated', payload);
};

const ensureParticipant = (swap, userId) => {
  if (swap.senderId !== userId && swap.receiverId !== userId) {
    throw ApiError.forbidden('You are not a participant in this swap.');
  }
};

const acceptSwap = async (swapId, userId) => {
  return sequelize.transaction(async (t) => {
    const swap = await SwapRequest.findByPk(swapId, { transaction: t, lock: t.LOCK.UPDATE });
    if (!swap) throw ApiError.notFound('Swap not found.');
    if (swap.receiverId !== userId) {
      throw ApiError.forbidden('Only the receiver can accept this swap.');
    }
    if (swap.status !== 'pending') {
      throw ApiError.badRequest(`Cannot accept swap with status "${swap.status}".`);
    }
    if (await areUsersBlocked(swap.senderId, swap.receiverId)) {
      throw ApiError.forbidden('Cannot accept swap because one user has blocked the other.');
    }

    swap.status = 'accepted';
    swap.acceptedAt = new Date();
    await swap.save({ transaction: t });

    // Mark items as pending swap
    const itemIds = [swap.senderItemId, swap.receiverItemId].filter(Boolean);
    if (itemIds.length > 0) {
      await ClothingItem.update(
        { status: 'pending', isAvailable: false },
        { where: { id: { [Op.in]: itemIds } }, transaction: t }
      );
    }

    // Auto-create conversation
    const [conversation] = await Conversation.findOrCreate({
      where: { swapRequestId: swap.id },
      defaults: { swapRequestId: swap.id },
      transaction: t,
    });

    return { swap, conversation };
  }).then(async ({ swap }) => {
    const [sender, receiver, senderItem, receiverItem] = await Promise.all([
      User.findByPk(swap.senderId),
      User.findByPk(swap.receiverId),
      ClothingItem.findByPk(swap.senderItemId),
      ClothingItem.findByPk(swap.receiverItemId),
    ]);

    await notificationService.createNotification(
      swap.senderId,
      NOTIFICATION_TYPES.SWAP_ACCEPTED,
      'Swap request accepted!',
      `${receiver.name} accepted your swap request for "${senderItem ? senderItem.title : 'offered item'}".`,
      { swapId: swap.id }
    );

    if (sender && sender.email) {
      emailService
        .sendSwapAcceptedEmail(
          sender.email,
          sender.name,
          receiver.name,
          senderItem ? senderItem.title : 'Offered Item',
          receiverItem ? receiverItem.title : 'Requested Item',
          swap.id
        )
        .catch((err) => logger.error(`Failed to send swap accepted email to ${sender.email}: ${err.message}`));
    }

    emitSwapUpdated(swap);
    return getSwapById(swap.id);
  });
};

const restoreItemsIfUnused = async (itemIds) => {
  const ids = (Array.isArray(itemIds) ? itemIds : [itemIds]).filter(Boolean);
  for (const id of ids) {
    const activeAccepted = await SwapRequest.findOne({
      where: {
        status: 'accepted',
        [Op.or]: [{ senderItemId: id }, { receiverItemId: id }],
      },
    });
    if (!activeAccepted) {
      await ClothingItem.update(
        { status: 'available', isAvailable: true },
        { where: { id, status: { [Op.in]: ['pending', 'available'] } } }
      );
    }
  }
};

const rejectSwap = async (swapId, userId) => {
  const swap = await SwapRequest.findByPk(swapId);
  if (!swap) throw ApiError.notFound('Swap not found.');
  if (swap.receiverId !== userId) {
    throw ApiError.forbidden('Only the receiver can reject this swap.');
  }
  if (swap.status !== 'pending') {
    throw ApiError.badRequest(`Cannot reject swap with status "${swap.status}".`);
  }

  swap.status = 'rejected';
  await swap.save();
  await restoreItemsIfUnused([swap.senderItemId, swap.receiverItemId]);

  const receiver = await User.findByPk(userId);
  await notificationService.createNotification(
    swap.senderId,
    NOTIFICATION_TYPES.SWAP_REJECTED,
    'Swap request rejected',
    `${receiver.name} declined your swap request.`,
    { swapId: swap.id }
  );

  emitSwapUpdated(swap);
  return getSwapById(swap.id);
};

const cancelSwap = async (swapId, userId) => {
  const swap = await SwapRequest.findByPk(swapId);
  if (!swap) throw ApiError.notFound('Swap not found.');
  ensureParticipant(swap, userId);
  if (!['pending', 'accepted'].includes(swap.status)) {
    throw ApiError.badRequest(`Cannot cancel swap with status "${swap.status}".`);
  }

  swap.status = 'cancelled';
  await swap.save();
  await restoreItemsIfUnused([swap.senderItemId, swap.receiverItemId]);

  const otherUserId = swap.senderId === userId ? swap.receiverId : swap.senderId;
  const actor = await User.findByPk(userId);
  await notificationService.createNotification(
    otherUserId,
    NOTIFICATION_TYPES.SWAP_CANCELLED,
    'Swap cancelled',
    `${actor.name} cancelled the swap request.`,
    { swapId: swap.id }
  );

  emitSwapUpdated(swap);
  return getSwapById(swap.id);
};

const completeSwap = async (swapId, userId) => {
  return sequelize.transaction(async (t) => {
    const swap = await SwapRequest.findByPk(swapId, { transaction: t, lock: t.LOCK.UPDATE });
    if (!swap) throw ApiError.notFound('Swap not found.');
    ensureParticipant(swap, userId);
    if (swap.status !== 'accepted') {
      throw ApiError.badRequest('Only accepted swaps can be completed.');
    }

    if (swap.senderId === userId) {
      if (swap.senderConfirmedAt) {
        throw ApiError.badRequest('You have already confirmed completion for this swap.');
      }
      swap.senderConfirmedAt = new Date();
    } else {
      if (swap.receiverConfirmedAt) {
        throw ApiError.badRequest('You have already confirmed completion for this swap.');
      }
      swap.receiverConfirmedAt = new Date();
    }

    if (swap.senderConfirmedAt && swap.receiverConfirmedAt) {
      swap.status = 'completed';
      const itemIdsToMarkSwapped = [swap.senderItemId, swap.receiverItemId].filter(Boolean);
      if (itemIdsToMarkSwapped.length > 0) {
        await ClothingItem.update(
          { status: 'swapped', isAvailable: false },
          { where: { id: { [Op.in]: itemIdsToMarkSwapped } }, transaction: t }
        );
      }
    }

    await swap.save({ transaction: t });
    return swap;
  }).then(async (swap) => {
    if (swap.status === 'completed') {
      await Promise.all([
        notificationService.createNotification(
          swap.senderId,
          NOTIFICATION_TYPES.SWAP_COMPLETED,
          'Swap completed',
          'Your swap has been completed. Please leave a review!',
          { swapId: swap.id }
        ),
        notificationService.createNotification(
          swap.receiverId,
          NOTIFICATION_TYPES.SWAP_COMPLETED,
          'Swap completed',
          'Your swap has been completed. Please leave a review!',
          { swapId: swap.id }
        ),
      ]);
    } else {
      const otherUserId = swap.senderId === userId ? swap.receiverId : swap.senderId;
      await notificationService.createNotification(
        otherUserId,
        'swap_pending_completion',
        'Swap completion pending',
        'The other party confirmed completion. Please confirm on your end too.',
        { swapId: swap.id },
        false
      );
    }
    emitSwapUpdated(swap);
    return getSwapById(swap.id);
  });
};

const updateSwapStatus = async (swapId, userId, status) => {
  switch (status) {
    case 'accepted':
      return acceptSwap(swapId, userId);
    case 'rejected':
      return rejectSwap(swapId, userId);
    case 'cancelled':
      return cancelSwap(swapId, userId);
    case 'completed':
      return completeSwap(swapId, userId);
    default:
      throw ApiError.badRequest(`Invalid status transition: ${status}`);
  }
};

const getUserSwaps = async (userId, { role = 'all', status, page = 1, limit = 20 } = {}) => {
  const offset = (page - 1) * limit;
  let where = {};
  if (role === 'sent') where.senderId = userId;
  else if (role === 'received') where.receiverId = userId;
  else where = { [Op.or]: [{ senderId: userId }, { receiverId: userId }] };

  if (status) where.status = status;

  const { rows, count } = await SwapRequest.findAndCountAll({
    where,
    include: includeForSwap,
    order: [['createdAt', 'DESC']],
    limit,
    offset,
    distinct: true,
  });
  return { items: rows, count };
};

module.exports = {
  createSwapRequest,
  getSwapById,
  acceptSwap,
  rejectSwap,
  cancelSwap,
  completeSwap,
  updateSwapStatus,
  getUserSwaps,
};
