'use strict';

const router = require('express').Router();
const notificationController = require('../controllers/notificationController');
const validators = require('../utils/validators');
const { authenticate, optionalAuth } = require('../middleware/authMiddleware');

// Public/Guest & Authenticated Device Registration
router.post(
  '/devices/register',
  optionalAuth,
  validators.deviceRegister,
  notificationController.registerDevice
);
router.post(
  '/devices/logout',
  authenticate,
  validators.deviceLogout,
  notificationController.logoutDevice
);
router.get('/devices', authenticate, notificationController.listMyDevices);

// Authenticated Notification Management
router.get('/', authenticate, notificationController.list);
router.get('/unread-count', authenticate, notificationController.unreadCount);

// Support both PUT and PATCH for mark as read
router.put('/read-all', authenticate, notificationController.markAllRead);
router.patch('/read-all', authenticate, notificationController.markAllRead);

router.put('/:id/read', authenticate, validators.idParamRule('id'), notificationController.markRead);
router.patch('/:id/read', authenticate, validators.idParamRule('id'), notificationController.markRead);

router.delete('/:id', authenticate, validators.idParamRule('id'), notificationController.remove);

module.exports = router;
