'use strict';

const router = require('express').Router();
const notificationController = require('../controllers/notificationController');
const validators = require('../utils/validators');
const { authenticate, optionalAuth } = require('../middleware/authMiddleware');
const webPushService = require('../services/webPushService');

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

// Self-hosted Web Push (VAPID)
router.get('/web-push/public-key', (req, res) => {
  res.json({ success: true, data: { publicKey: webPushService.getPublicKey() } });
});
router.post('/web-push/subscribe', authenticate, (req, res) => {
  const subscription = req.body?.subscription || req.body;
  if (!subscription?.endpoint) {
    return res.status(400).json({ success: false, message: 'Invalid push subscription' });
  }
  webPushService.subscribe(req.user.id, subscription);
  return res.json({ success: true, message: 'Subscribed to Web Push' });
});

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
