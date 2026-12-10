'use strict';

const notificationService = require('../services/notificationService');
const pushNotificationService = require('../services/pushNotificationService');
const { Device } = require('../models');
const ApiError = require('../utils/ApiError');
const { success, paginated, asyncHandler, buildPagination } = require('../utils/response');

const registerDevice = asyncHandler(async (req, res) => {
  const { expoPushToken, platform = 'android', installationId, allowGeneralNotifications } = req.body;

  if (!expoPushToken) {
    throw ApiError.badRequest('expoPushToken is required.');
  }

  if (!installationId) {
    throw ApiError.badRequest('installationId is required.');
  }

  if (!pushNotificationService.isValidExpoPushToken(expoPushToken)) {
    throw ApiError.badRequest('Invalid Expo push token format.');
  }

  // Derive userId strictly from authenticated context, never from raw untrusted body
  const userId = req.user ? req.user.id : null;
  const normalizedPlatform = ['android', 'ios', 'web'].includes(platform.toLowerCase())
    ? platform.toLowerCase()
    : 'android';

  // Find existing device by installationId and/or push token so token rotation never hits unique collision
  const [deviceByInstall, deviceByToken] = await Promise.all([
    Device.findOne({ where: { installationId } }),
    Device.findOne({ where: { expoPushToken } }),
  ]);

  let device = deviceByInstall || deviceByToken;

  if (deviceByToken && deviceByInstall && deviceByToken.id !== deviceByInstall.id) {
    if (deviceByToken.userId && (!userId || deviceByToken.userId !== userId)) {
      throw ApiError.forbidden('This device token is bound to another user account.');
    }
    // Same user or orphaned duplicate row holding the refreshed token — remove stale row before updating
    await deviceByToken.destroy();
  }

  if (device) {
    // Prevent unauthenticated hijacking or overriding another user's registered device.
    // Re-binding a device owned by another user is only permitted when BOTH installationId and expoPushToken
    // match the same physical device AND the caller is authenticated (switching accounts on the same phone).
    if (!userId && device.userId) {
      throw ApiError.forbidden('Authentication required to modify a registered user device.');
    }
    if (
      device.userId &&
      device.userId !== userId &&
      (device.installationId !== installationId || device.expoPushToken !== expoPushToken)
    ) {
      throw ApiError.forbidden('This device token is bound to another user account.');
    }

    device.installationId = installationId;
    device.expoPushToken = expoPushToken;
    device.platform = normalizedPlatform;
    if (userId) {
      device.userId = userId;
      device.accountNotificationsEnabled = true;
    }
    device.isActive = true;
    if (allowGeneralNotifications !== undefined) {
      device.allowGeneralNotifications = Boolean(allowGeneralNotifications);
    }
    device.lastSeenAt = new Date();
    await device.save();
  } else {
    device = await Device.create({
      userId,
      expoPushToken,
      platform: normalizedPlatform,
      installationId,
      isActive: true,
      allowGeneralNotifications: allowGeneralNotifications !== undefined ? Boolean(allowGeneralNotifications) : true,
      accountNotificationsEnabled: Boolean(userId),
      lastSeenAt: new Date(),
    });
  }

  return success(
    res,
    200,
    {
      registered: true,
      deviceId: device.id,
      userId: device.userId,
      platform: device.platform,
      accountNotificationsEnabled: device.accountNotificationsEnabled,
      allowGeneralNotifications: device.allowGeneralNotifications,
    },
    'Device registered successfully.'
  );
});

const logoutDevice = asyncHandler(async (req, res) => {
  const { installationId, expoPushToken } = req.body;

  if (!installationId && !expoPushToken) {
    throw ApiError.badRequest('installationId or expoPushToken is required to unlink device.');
  }

  const whereClause = {};
  if (installationId) whereClause.installationId = installationId;
  else if (expoPushToken) whereClause.expoPushToken = expoPushToken;

  const device = await Device.findOne({ where: whereClause });

  if (device) {
    if (device.userId && device.userId !== req.user.id && req.user.role !== 'admin') {
      throw ApiError.forbidden('You do not have permission to unlink this device.');
    }

    // Only unlink this specific installation, preserve general notification preference
    device.userId = null;
    device.accountNotificationsEnabled = false;
    device.lastSeenAt = new Date();
    await device.save();
  }

  return success(
    res,
    200,
    { unlinked: true },
    'Device unlinked from authenticated user account.'
  );
});

const list = asyncHandler(async (req, res) => {
  const page = parseInt(req.query.page || '1', 10);
  const limit = parseInt(req.query.limit || '20', 10);
  const result = await notificationService.getNotifications(req.user.id, page, limit);
  const unread = await notificationService.getUnreadCount(req.user.id);
  return paginated(
    res,
    200,
    result.items,
    { ...buildPagination(result.count, page, limit), unread },
    'Notifications fetched.'
  );
});

const markRead = asyncHandler(async (req, res) => {
  const id = parseInt(req.params.id, 10);
  const n = await notificationService.markAsRead(id, req.user.id);
  return success(res, 200, n, 'Marked as read.');
});

const markAllRead = asyncHandler(async (req, res) => {
  const count = await notificationService.markAllAsRead(req.user.id);
  return success(res, 200, { markedRead: count }, 'All marked as read.');
});

const unreadCount = asyncHandler(async (req, res) => {
  const count = await notificationService.getUnreadCount(req.user.id);
  return success(res, 200, { unread: count }, 'Unread count.');
});

const listMyDevices = asyncHandler(async (req, res) => {
  const devices = await Device.findAll({
    where: { userId: req.user.id },
    attributes: [
      'id',
      'platform',
      'installationId',
      'isActive',
      'allowGeneralNotifications',
      'accountNotificationsEnabled',
      'lastSeenAt',
      'createdAt',
    ],
    order: [['lastSeenAt', 'DESC']],
  });
  return success(res, 200, devices, 'Registered devices fetched.');
});

const remove = asyncHandler(async (req, res) => {
  const id = parseInt(req.params.id, 10);
  await notificationService.deleteNotification(id, req.user.id);
  return success(res, 200, { deleted: true, id }, 'Notification deleted.');
});

module.exports = {
  registerDevice,
  logoutDevice,
  listMyDevices,
  list,
  markRead,
  markAllRead,
  unreadCount,
  remove,
};
