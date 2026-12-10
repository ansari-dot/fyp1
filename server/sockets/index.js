'use strict';

const { Server } = require('socket.io');
const { Op } = require('sequelize');
const { verifyAccessToken } = require('../utils/tokens');
const { parseDbDate } = require('../utils/dateUtils');
const { isOriginAllowed } = require('../middleware/corsMiddleware');
const { User, UserSession, SwapRequest } = require('../models');
const logger = require('../utils/logger');
const chatService = require('../services/chatService');
const notificationService = require('../services/notificationService');
const { areUsersBlocked } = require('../utils/blockFilter');

const MAX_PRESENCE_QUERY_IDS = 100;
const PRESENCE_RETENTION_MS = 24 * 60 * 60 * 1000;

const initSocketIO = (httpServer) => {
  const io = new Server(httpServer, {
    cors: {
      origin: (origin, callback) => {
        if (isOriginAllowed(origin)) return callback(null, true);
        return callback(null, false);
      },
      credentials: true,
      methods: ['GET', 'POST'],
    },
    pingTimeout: 60000,
    pingInterval: 25000,
  });

  // Authentication middleware: verify JWT, active user account, and non-revoked session
  io.use(async (socket, next) => {
    try {
      const authHeader = socket.handshake.headers?.authorization;
      const token =
        socket.handshake.auth?.token ||
        (authHeader && authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : null);
      if (!token) return next(new Error('Authentication required'));

      const decoded = verifyAccessToken(token);

      const user = await User.findByPk(decoded.id, {
        attributes: ['id', 'role', 'name', 'status'],
      });
      if (!user) return next(new Error('User not found'));
      if (user.status !== 'active') return next(new Error('Account is not active'));

      if (!decoded.sid) {
        return next(new Error('Session identifier missing'));
      }
      const session = await UserSession.findOne({
        where: { id: decoded.sid, userId: decoded.id },
        attributes: ['id', 'revokedAt', 'expiresAt'],
      });
      const sessionExpiresAt = session ? parseDbDate(session.expiresAt) : null;
      if (!session || session.revokedAt || !sessionExpiresAt || sessionExpiresAt <= new Date()) {
        return next(new Error('Session expired or revoked'));
      }

      socket.data.user = {
        id: user.id,
        role: user.role,
        name: user.name,
        sid: decoded.sid,
      };
      next();
    } catch (err) {
      logger.warn(`Socket auth failed: ${err.message}`);
      next(new Error('Invalid or expired token'));
    }
  });

  // Per-user rate limiter for messages (token bucket)
  const messageBuckets = new Map();
  const rateLimit = (userId, max = 30, windowMs = 60_000) => {
    const now = Date.now();
    let bucket = messageBuckets.get(userId);
    if (!bucket || bucket.resetAt < now) {
      bucket = { count: 0, resetAt: now + windowMs };
      messageBuckets.set(userId, bucket);
    }
    bucket.count += 1;
    return bucket.count <= max;
  };

  // ===== Presence tracking (scoped strictly to conversation partners) =====
  // userId -> { count: number, lastSeen: ISOString, updatedAt: number }
  const presence = new Map();

  const getSharedPartnerIds = async (userId) => {
    try {
      const swaps = await SwapRequest.findAll({
        where: {
          [Op.or]: [{ senderId: userId }, { receiverId: userId }],
          status: { [Op.in]: ['accepted', 'completed'] },
        },
        attributes: ['senderId', 'receiverId'],
      });
      const partnerIds = new Set();
      for (const s of swaps) {
        const otherId = s.senderId === userId ? s.receiverId : s.senderId;
        if (otherId && otherId !== userId) partnerIds.add(otherId);
      }
      return Array.from(partnerIds);
    } catch (err) {
      logger.debug(`Presence partner lookup failed for user ${userId}: ${err.message}`);
      return [];
    }
  };

  const emitPresenceToPartners = async (userId, payload) => {
    const partnerIds = await getSharedPartnerIds(userId);
    for (const partnerId of partnerIds) {
      io.to(`user:${partnerId}`).emit('presence:update', payload);
    }
  };

  const setOnline = (userId) => {
    const now = Date.now();
    const entry = presence.get(userId) || {
      count: 0,
      lastSeen: new Date(now).toISOString(),
      updatedAt: now,
    };
    entry.count += 1;
    entry.lastSeen = new Date(now).toISOString();
    entry.updatedAt = now;
    presence.set(userId, entry);
    if (entry.count === 1) {
      void emitPresenceToPartners(userId, { userId, online: true, lastSeen: entry.lastSeen });
    }
  };

  const setOffline = (userId) => {
    const entry = presence.get(userId);
    if (!entry) return;
    const now = Date.now();
    entry.count = Math.max(0, entry.count - 1);
    entry.lastSeen = new Date(now).toISOString();
    entry.updatedAt = now;
    presence.set(userId, entry);
    if (entry.count === 0) {
      void emitPresenceToPartners(userId, { userId, online: false, lastSeen: entry.lastSeen });
    }
  };

  const getPresenceFor = async (requesterId, userIds) => {
    const rawList = Array.isArray(userIds) ? userIds.slice(0, MAX_PRESENCE_QUERY_IDS) : [];
    const allowedPartners = new Set(await getSharedPartnerIds(requesterId));
    return rawList
      .map((id) => Number(id))
      .filter((id) => Number.isInteger(id) && (id === requesterId || allowedPartners.has(id)))
      .map((id) => {
        const entry = presence.get(id);
        return {
          userId: id,
          online: !!(entry && entry.count > 0),
          lastSeen: entry?.lastSeen || null,
        };
      });
  };

  // Periodic cleanup of expired rate-limit buckets and stale offline presence entries
  const cleanupTimer = setInterval(() => {
    const now = Date.now();
    for (const [uid, bucket] of messageBuckets.entries()) {
      if (bucket.resetAt <= now) messageBuckets.delete(uid);
    }
    for (const [uid, entry] of presence.entries()) {
      if (entry.count === 0 && now - entry.updatedAt > PRESENCE_RETENTION_MS) {
        presence.delete(uid);
      }
    }
  }, 10 * 60 * 1000);
  if (typeof cleanupTimer.unref === 'function') {
    cleanupTimer.unref();
  }

  io.on('connection', (socket) => {
    const userId = socket.data.user.id;
    logger.info(`Socket connected: ${socket.id} (user ${userId})`);

    // Personal room for direct notifications
    socket.join(`user:${userId}`);

    setOnline(userId);

    socket.emit('connected', { userId, socketId: socket.id });

    socket.on('presence:get', async ({ userIds } = {}, ack) => {
      const states = await getPresenceFor(userId, userIds);
      if (typeof ack === 'function') ack({ ok: true, states });
      else socket.emit('presence:state', { states });
    });

    socket.on('join-room', async ({ conversationId }, ack) => {
      try {
        if (!conversationId) throw new Error('conversationId required');
        const { swap } = await chatService.ensureParticipant(conversationId, userId);
        const otherUserId = swap.senderId === userId ? swap.receiverId : swap.senderId;
        if (await areUsersBlocked(userId, otherUserId)) {
          throw new Error('You cannot join a conversation when a block is active');
        }
        socket.join(`conversation:${conversationId}`);
        if (typeof ack === 'function') ack({ ok: true });
      } catch (err) {
        if (typeof ack === 'function') ack({ ok: false, error: err.message });
        socket.emit('error', { event: 'join-room', message: err.message });
      }
    });

    socket.on('leave-room', ({ conversationId }) => {
      if (conversationId) socket.leave(`conversation:${conversationId}`);
    });

    socket.on('send-message', async ({ conversationId, message, attachmentUrl }, ack) => {
      try {
        if (!conversationId || !message) throw new Error('conversationId and message required');
        if (!rateLimit(userId)) throw new Error('Message rate limit exceeded');
        if (typeof message !== 'string' || message.length > 5000) {
          throw new Error('Message must be 1-5000 characters');
        }

        const saved = await chatService.createMessage(conversationId, userId, {
          message: message.trim(),
          attachmentUrl,
        });

        const payload = {
          id: saved.id,
          conversationId,
          senderId: saved.senderId,
          senderName: saved.sender?.name,
          senderAvatar: saved.sender?.profileImage,
          message: saved.message,
          attachmentUrl: saved.attachmentUrl,
          createdAt: saved.createdAt,
        };

        io.to(`conversation:${conversationId}`).emit('receive-message', payload);

        // Also emit to participants' user rooms so Navbar updates unread badge anywhere on site
        const participants =
          saved._participants ||
          (await chatService.ensureParticipant(conversationId, userId)).swap;
        if (participants) {
          io.to(`user:${participants.senderId}`).emit('receive-message', payload);
          io.to(`user:${participants.receiverId}`).emit('receive-message', payload);
        }

        if (typeof ack === 'function') ack({ ok: true, message: payload });
      } catch (err) {
        if (typeof ack === 'function') ack({ ok: false, error: err.message });
        socket.emit('error', { event: 'send-message', message: err.message });
      }
    });

    socket.on('typing', ({ conversationId }) => {
      if (!conversationId) return;
      const room = `conversation:${conversationId}`;
      if (!socket.rooms.has(room)) return;
      socket.to(room).emit('typing-indicator', {
        userId,
        userName: socket.data.user.name || 'User',
        conversationId,
      });
    });

    socket.on('stop-typing', ({ conversationId }) => {
      if (!conversationId) return;
      const room = `conversation:${conversationId}`;
      if (!socket.rooms.has(room)) return;
      socket.to(room).emit('stop-typing-indicator', {
        userId,
        conversationId,
      });
    });

    socket.on('message-read', async ({ conversationId, messageId }) => {
      try {
        if (messageId) {
          const msg = await chatService.markMessageRead(messageId, userId);
          if (msg && conversationId) {
            const receiptPayload = {
              messageId: msg.id,
              conversationId,
              readBy: userId,
              readAt: msg.readAt,
            };
            io.to(`conversation:${conversationId}`).emit('read-receipt', receiptPayload);
            io.to(`user:${userId}`).emit('read-receipt', receiptPayload);
          }
        } else if (conversationId) {
          await chatService.markConversationRead(conversationId, userId);
          const receiptPayload = {
            conversationId,
            readBy: userId,
            readAt: new Date(),
          };
          io.to(`conversation:${conversationId}`).emit('read-receipt', receiptPayload);
          io.to(`user:${userId}`).emit('read-receipt', receiptPayload);
        }
      } catch (err) {
        socket.emit('error', { event: 'message-read', message: err.message });
      }
    });

    socket.on('disconnect', (reason) => {
      logger.debug(`Socket disconnected: ${socket.id} (user ${userId}) reason=${reason}`);
      setOffline(userId);
      const bucket = messageBuckets.get(userId);
      if (bucket && bucket.resetAt <= Date.now()) {
        messageBuckets.delete(userId);
      }
    });
  });

  // Inject io reference into notification service for real-time pushes
  notificationService.setIO(io);

  return io;
};

module.exports = { initSocketIO };
