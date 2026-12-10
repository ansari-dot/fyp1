'use strict';

const adminService = require('../services/adminService');
const reportService = require('../services/reportService');
const { success, paginated, asyncHandler, buildPagination } = require('../utils/response');

const listUsers = asyncHandler(async (req, res) => {
    const page = parseInt(req.query.page || '1', 10);
    const limit = parseInt(req.query.limit || '20', 10);
    const result = await adminService.listUsers({
        page,
        limit,
        search: req.query.search,
        status: req.query.status,
        role: req.query.role,
    });
    return paginated(
        res,
        200,
        result.items,
        buildPagination(result.count, page, limit),
        'Users fetched.'
    );
});

const updateUserStatus = asyncHandler(async (req, res) => {
    const id = parseInt(req.params.id, 10);
    const user = await adminService.setUserStatus(id, req.body.status, req.user.id);
    return success(res, 200, user, `User status updated to ${user.status}.`);
});

const listReports = asyncHandler(async (req, res) => {
    const page = parseInt(req.query.page || '1', 10);
    const limit = parseInt(req.query.limit || '20', 10);
    const status = req.query.status || null;
    const result = await reportService.listReports(status, page, limit);
    return paginated(
        res,
        200,
        result.items,
        buildPagination(result.count, page, limit),
        'Reports fetched.'
    );
});

const updateReportStatus = asyncHandler(async (req, res) => {
    const id = parseInt(req.params.id, 10);
    const r = await reportService.updateReportStatus(
        id,
        req.user.id,
        req.body.status,
        req.body.adminNotes
    );
    return success(res, 200, r, 'Report updated.');
});

const stats = asyncHandler(async (_req, res) => {
    const data = await adminService.getStats();
    return success(res, 200, data, 'Platform stats.');
});

const listAllItems = asyncHandler(async (req, res) => {
    const page = parseInt(req.query.page || '1', 10);
    const limit = parseInt(req.query.limit || '20', 10);
    const result = await adminService.listAllItems({
        page,
        limit,
        search: req.query.search,
        available: req.query.available === undefined ? undefined : req.query.available === 'true',
    });
    return paginated(
        res,
        200,
        result.items,
        buildPagination(result.count, page, limit),
        'Items fetched.'
    );
});

const removeItem = asyncHandler(async (req, res) => {
    const id = parseInt(req.params.id, 10);
    const item = await adminService.removeItem(id);
    return success(res, 200, item, 'Item removed.');
});

const sendUserNotification = asyncHandler(async (req, res) => {
    const { userId, title, message, data } = req.body;
    if (!userId || !title || !message) {
        return res.status(400).json({ success: false, message: 'userId, title, and message are required.' });
    }

    const notificationService = require('../services/notificationService');

    // createNotification already handles DB persistence, real-time socket emission, and pushNotificationService.sendToUser
    const notification = await notificationService.createNotification(
        userId,
        'system',
        title,
        message,
        data || null,
        false // email optional
    );

    return success(res, 200, { notification }, 'Notification sent to user.');
});

const sendRoleNotification = asyncHandler(async (req, res) => {
    const { role, title, message, data } = req.body;
    if (!role || !title || !message) {
        return res.status(400).json({ success: false, message: 'role, title, and message are required.' });
    }

    const pushNotificationService = require('../services/pushNotificationService');
    const tickets = await pushNotificationService.sendToRole(role, {
        title,
        body: message,
        data: data || {},
    });

    return success(res, 200, { role, sentCount: tickets.length, tickets }, `Broadcast sent to role: ${role}.`);
});

const sendGeneralNotification = asyncHandler(async (req, res) => {
    const { title, message, data } = req.body;
    if (!title || !message) {
        return res.status(400).json({ success: false, message: 'title and message are required.' });
    }

    const pushNotificationService = require('../services/pushNotificationService');
    const tickets = await pushNotificationService.sendGeneral({
        title,
        body: message,
        data: data || {},
    });

    return success(res, 200, { broadcast: true, sentCount: tickets.length, tickets }, 'General announcement broadcast sent.');
});

module.exports = {
    listUsers,
    updateUserStatus,
    listReports,
    updateReportStatus,
    stats,
    listAllItems,
    removeItem,
    sendUserNotification,
    sendRoleNotification,
    sendGeneralNotification,
};