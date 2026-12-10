'use strict';

const chatService = require('../services/chatService');
const { success, paginated, asyncHandler, buildPagination } = require('../utils/response');

const listConversations = asyncHandler(async (req, res) => {
  const page = parseInt(req.query.page || '1', 10);
  const limit = parseInt(req.query.limit || '20', 10);
  const result = await chatService.getConversations(req.user.id, page, limit);
  return paginated(
    res,
    200,
    result.items,
    buildPagination(result.count, page, limit),
    'Conversations fetched.'
  );
});

const getMessages = asyncHandler(async (req, res) => {
  const conversationId = parseInt(req.params.id, 10);
  const page = parseInt(req.query.page || '1', 10);
  const limit = parseInt(req.query.limit || '50', 10);
  const result = await chatService.getMessages(conversationId, req.user.id, page, limit);
  return paginated(
    res,
    200,
    result.items,
    buildPagination(result.count, page, limit),
    'Messages fetched.'
  );
});

const sendMessage = asyncHandler(async (req, res) => {
  const conversationId = parseInt(req.params.id, 10);
  const msg = await chatService.createMessage(conversationId, req.user.id, req.body);

  // Push real-time
  const io = req.app.get('io');
  if (io) {
    const payload = {
      id: msg.id,
      conversationId,
      senderId: msg.senderId,
      senderName: msg.sender?.name,
      message: msg.message,
      attachmentUrl: msg.attachmentUrl,
      createdAt: msg.createdAt,
    };
    io.to(`conversation:${conversationId}`).emit('receive-message', payload);
    const participants =
      msg._participants ||
      (await chatService.ensureParticipant(conversationId, req.user.id).catch(() => ({}))).swap;
    if (participants) {
      io.to(`user:${participants.senderId}`).emit('receive-message', payload);
      io.to(`user:${participants.receiverId}`).emit('receive-message', payload);
    }
  }

  return success(res, 201, msg, 'Message sent.');
});

const markRead = asyncHandler(async (req, res) => {
  const conversationId = parseInt(req.params.id, 10);
  const count = await chatService.markConversationRead(conversationId, req.user.id);
  const io = req.app.get('io');
  if (io) {
    const payload = { conversationId, readBy: req.user.id, readAt: new Date() };
    io.to(`conversation:${conversationId}`).emit('read-receipt', payload);
    io.to(`user:${req.user.id}`).emit('read-receipt', payload);
  }
  return success(res, 200, { markedRead: count }, 'Marked as read.');
});

module.exports = { listConversations, getMessages, sendMessage, markRead };
