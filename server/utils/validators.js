'use strict';

const { body, param, query, validationResult } = require('express-validator');

const SENSITIVE_FIELD_RE = /password|token|otp|secret|code/i;

const handleValidationErrors = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(422).json({
      success: false,
      message: 'Validation failed',
      details: errors.array().map((e) => {
        const field = e.path || e.param;
        return {
          field,
          message: e.msg,
          value: SENSITIVE_FIELD_RE.test(String(field)) ? '[REDACTED]' : e.value,
        };
      }),
    });
  }
  next();
};

const passwordRuleFor = (fieldName = 'password') =>
  body(fieldName)
    .isString()
    .isLength({ min: 8, max: 128 })
    .withMessage(`${fieldName} must be 8-128 characters`)
    .matches(/[A-Za-z]/)
    .withMessage(`${fieldName} must contain a letter`)
    .matches(/\d/)
    .withMessage(`${fieldName} must contain a digit`);

const passwordRule = passwordRuleFor('password');

const emailRule = body('email')
  .isEmail()
  .withMessage('Invalid email')
  .normalizeEmail()
  .isLength({ max: 100 });

// Signup: only well-known real providers allowed — blocks fake/disposable domains
const ALLOWED_SIGNUP_DOMAINS = new Set([
  'gmail.com', 'googlemail.com',
  'yahoo.com', 'yahoo.co.uk', 'yahoo.co.in', 'yahoo.com.au', 'ymail.com',
  'outlook.com', 'hotmail.com', 'hotmail.co.uk', 'live.com', 'msn.com',
  'icloud.com', 'me.com', 'mac.com',
  'protonmail.com', 'proton.me',
  'zoho.com', 'aol.com', 'mail.com',
]);

const registerEmailRule = body('email')
  .isEmail()
  .withMessage('Invalid email address')
  .normalizeEmail()
  .isLength({ max: 100 })
  .custom((value) => {
    const domain = value.split('@')[1]?.toLowerCase();
    if (!domain || !ALLOWED_SIGNUP_DOMAINS.has(domain)) {
      throw new Error('Please use a real email provider (Gmail, Yahoo, Outlook, iCloud, etc.)');
    }
    return true;
  });

const idParamChain = (name = 'id') =>
  param(name).isInt({ min: 1 }).withMessage(`${name} must be a positive integer`).toInt();

const idParamRule = (name = 'id') => [idParamChain(name), handleValidationErrors];

const paginationRules = [
  query('page').optional().isInt({ min: 1 }).withMessage('page must be ≥ 1').toInt(),
  query('limit').optional().isInt({ min: 1, max: 100 }).withMessage('limit must be 1-100').toInt(),
];

const validators = {
  // ---------- AUTH ----------
  register: [
    body('name').isString().trim().isLength({ min: 2, max: 100 }).withMessage('Name 2-100 chars'),
    registerEmailRule,
    passwordRule,
    body('gender').isIn(['male', 'female', 'other']).withMessage('gender must be male/female/other'),
    body('phone').optional().isString().isLength({ max: 20 }),
    body('dateOfBirth').optional().isISO8601().toDate(),
    handleValidationErrors,
  ],
  login: [
    emailRule,
    body('password').isString().notEmpty().withMessage('password required'),
    body('installationId').optional({ nullable: true }).isString().isLength({ max: 100 }),
    handleValidationErrors,
  ],
  verifyOtp: [
    emailRule,
    body('otp').isString().trim().matches(/^\d{6}$/).withMessage('OTP must be 6 digits'),
    body('installationId').optional({ nullable: true }).isString().isLength({ max: 100 }),
    handleValidationErrors,
  ],
  resendOtp: [emailRule, handleValidationErrors],
  googleExchange: [
    body('code').isString().isLength({ min: 32, max: 128 }).withMessage('Invalid authorization code'),
    body('installationId').optional({ nullable: true }).isString().isLength({ max: 100 }),
    handleValidationErrors,
  ],
  forgotPassword: [emailRule, handleValidationErrors],
  verifyResetOtp: [
    emailRule,
    body('otp').isString().trim().matches(/^\d{6}$/).withMessage('OTP must be 6 digits'),
    handleValidationErrors,
  ],
  resetPassword: [
    body('token').isString().notEmpty(),
    passwordRule,
    handleValidationErrors,
  ],
  changePassword: [
    body('currentPassword').isString().notEmpty().withMessage('currentPassword required'),
    passwordRuleFor('newPassword'),
    handleValidationErrors,
  ],
  verifyEmail: [param('token').isString().isLength({ min: 32, max: 200 }), handleValidationErrors],

  // ---------- USERS ----------
  updateProfile: [
    body('name').optional().isString().trim().isLength({ min: 2, max: 100 }),
    body('bio').optional().isString().isLength({ max: 1000 }),
    body('phone').optional().isString().isLength({ max: 20 }),
    body('gender').optional().isIn(['male', 'female', 'other']),
    body('profileImage').optional().isString().isLength({ max: 500 }),
    body('dateOfBirth').optional().isISO8601().toDate(),
    body('location').optional().isString().trim().isLength({ max: 150 }),
    body('address').optional().isString().isLength({ max: 500 }),
    body('latitude').optional({ nullable: true }).isFloat({ min: -90, max: 90 }).toFloat(),
    body('longitude').optional({ nullable: true }).isFloat({ min: -180, max: 180 }).toFloat(),
    body('locationSource').optional().isIn(['gps', 'manual']),
    handleValidationErrors,
  ],
  updatePreferences: [
    body('preferredGender').optional().isIn(['male', 'female', 'unisex', 'any']),
    body('preferredSizes').optional().isArray(),
    body('preferredColors').optional().isArray(),
    body('preferredStyles').optional().isArray(),
    body('preferredCategories').optional().isArray(),
    body('preferredCondition').optional().isIn(['new', 'like_new', 'good', 'fair', 'any']),
    body('preferredRadiusKm').optional().isInt({ min: 1, max: 500 }).toInt(),
    handleValidationErrors,
  ],
  onboarding: [
    body('preferredGender').optional().isIn(['male', 'female', 'unisex', 'any']),
    body('preferredSizes').optional().isArray(),
    body('preferredColors').optional().isArray(),
    body('preferredStyles').optional().isArray(),
    body('preferredCategories').optional().isArray(),
    body('preferredCondition').optional().isIn(['new', 'like_new', 'good', 'fair', 'any']),
    body('preferredRadiusKm').optional().isInt({ min: 1, max: 500 }).toInt(),
    body('location').optional().isString().trim().isLength({ max: 150 }),
    body('latitude').optional({ nullable: true }).isFloat({ min: -90, max: 90 }).toFloat(),
    body('longitude').optional({ nullable: true }).isFloat({ min: -180, max: 180 }).toFloat(),
    body('locationSource').optional().isIn(['gps', 'manual']),
    handleValidationErrors,
  ],
  updatePrivacy: [
    body('isProfilePublic').optional().isBoolean().toBoolean(),
    body('showDistance').optional().isBoolean().toBoolean(),
    body('readReceipts').optional().isBoolean().toBoolean(),
    handleValidationErrors,
  ],
  deleteAccount: [
    body('password').optional().isString().isLength({ max: 128 }),
    handleValidationErrors,
  ],
  blockUser: [
    idParamChain('id'),
    body('reason').optional({ nullable: true }).isString().trim().isLength({ max: 255 }),
    handleValidationErrors,
  ],
  sessionIdParam: [
    param('id').isString().trim().isLength({ min: 10, max: 64 }).withMessage('Invalid session ID'),
    handleValidationErrors,
  ],

  // ---------- ITEMS ----------
  createItem: [
    body('title').isString().trim().isLength({ min: 2, max: 150 }),
    body('description').optional({ checkFalsy: true }).isString().isLength({ max: 5000 }),
    body('categoryId')
      .customSanitizer((val, { req }) => val || req.body.mainCategory)
      .isInt({ min: 1 })
      .toInt(),
    body('location').isString().trim().isLength({ min: 2, max: 150 }),
    body('size').isString().isLength({ min: 1, max: 50 }),
    body('gender').isIn(['male', 'female', 'unisex']),
    body('condition').isIn(['new', 'like_new', 'good', 'fair']),
    body('color').isString().trim().isLength({ min: 1, max: 50 }),
    body('sleeveLength').isIn(['short', 'half', 'long']),
    body('pattern').isIn(['plain', 'embroidered', 'floral', 'printed', 'checked']),
    body('occasion').isIn(['party', 'wedding', 'sports', 'formal', 'casual']),
    body('season').isIn(['summer', 'winter', 'undefined']),
    body('brand').optional({ checkFalsy: true }).isString().isLength({ max: 100 }),
    body('productType').optional({ checkFalsy: true }).isString().trim().isLength({ max: 80 }),
    body('department').optional({ checkFalsy: true }).isString().trim().isLength({ max: 80 }),
    body('style').optional({ checkFalsy: true }).isString().trim().isLength({ max: 80 }),
    body('fit').optional({ checkFalsy: true }).isString().trim().isLength({ max: 80 }),
    body('neckline').optional({ checkFalsy: true }).isString().trim().isLength({ max: 80 }),
    body('length').optional({ checkFalsy: true }).isString().trim().isLength({ max: 80 }),
    body('pieceCount').optional({ checkFalsy: true }).isString().trim().isLength({ max: 80 }),
    body('tags').optional({ checkFalsy: true }).isString().isLength({ max: 1000 }),
    body('latitude').optional({ nullable: true, checkFalsy: true }).isFloat({ min: -90, max: 90 }).toFloat(),
    body('longitude').optional({ nullable: true, checkFalsy: true }).isFloat({ min: -180, max: 180 }).toFloat(),
    handleValidationErrors,
  ],
  updateItem: [
    idParamChain('id'),
    body('title').optional().isString().trim().isLength({ min: 2, max: 150 }),
    body('description').optional().isString().isLength({ max: 5000 }),
    body('categoryId')
      .optional()
      .customSanitizer((val, { req }) => val || req.body.mainCategory)
      .isInt({ min: 1 })
      .toInt(),
    body('location').optional().isString().trim().isLength({ min: 2, max: 150 }),
    body('size').optional().isString().isLength({ min: 1, max: 50 }),
    body('gender').optional().isIn(['male', 'female', 'unisex']),
    body('condition').optional().isIn(['new', 'like_new', 'good', 'fair']),
    body('color').optional().isString().isLength({ min: 1, max: 50 }),
    body('sleeveLength').optional().isIn(['short', 'half', 'long']),
    body('pattern').optional().isIn(['plain', 'embroidered', 'floral', 'printed', 'checked']),
    body('occasion').optional().isIn(['party', 'wedding', 'sports', 'formal', 'casual']),
    body('season').optional().isIn(['summer', 'winter', 'undefined']),
    body('brand').optional().isString().isLength({ max: 100 }),
    body('productType').optional({ nullable: true }).isString().trim().isLength({ max: 80 }),
    body('department').optional({ nullable: true }).isString().trim().isLength({ max: 80 }),
    body('style').optional({ nullable: true }).isString().trim().isLength({ max: 80 }),
    body('fit').optional({ nullable: true }).isString().trim().isLength({ max: 80 }),
    body('neckline').optional({ nullable: true }).isString().trim().isLength({ max: 80 }),
    body('length').optional({ nullable: true }).isString().trim().isLength({ max: 80 }),
    body('pieceCount').optional({ nullable: true }).isString().trim().isLength({ max: 80 }),
    body('isAvailable').optional().isBoolean().toBoolean(),
    body('status').optional().isIn(['available', 'pending', 'swapped', 'unavailable']),
    body('latitude').optional({ nullable: true }).isFloat({ min: -90, max: 90 }).toFloat(),
    body('longitude').optional({ nullable: true }).isFloat({ min: -180, max: 180 }).toFloat(),
    handleValidationErrors,
  ],
  itemSearch: [
    query('q').optional().isString().isLength({ max: 200 }),
    query('categoryId').optional().isInt({ min: 1 }).toInt(),
    query('gender').optional().isIn(['male', 'female', 'unisex']),
    query('condition').optional().isIn(['new', 'like_new', 'good', 'fair']),
    query('size').optional().isString().isLength({ max: 50 }),
    query('color').optional().isString().isLength({ max: 50 }),
    query('sleeveLength').optional().isIn(['short', 'half', 'long']),
    query('pattern').optional().isIn(['plain', 'embroidered', 'floral', 'printed', 'checked']),
    query('occasion').optional().isIn(['party', 'wedding', 'sports', 'formal', 'casual']),
    query('season').optional().isIn(['summer', 'winter', 'undefined']),
    query('brand').optional().isString().isLength({ max: 100 }),
    query('location').optional().isString().isLength({ max: 150 }),
    query('lat').optional().isFloat({ min: -90, max: 90 }).toFloat(),
    query('lng').optional().isFloat({ min: -180, max: 180 }).toFloat(),
    query('maxDistanceKm').optional().isFloat({ min: 0.5, max: 500 }).toFloat(),
    query('radius').optional().isFloat({ min: 0.5, max: 500 }).toFloat(),
    query('sortBy').optional().isIn(['recent', 'nearest', 'most_swapped']),
    ...paginationRules,
    handleValidationErrors,
  ],
  nearbyItems: [
    query('lat').isFloat({ min: -90, max: 90 }).withMessage('Valid lat (-90 to 90) is required').toFloat(),
    query('lng').isFloat({ min: -180, max: 180 }).withMessage('Valid lng (-180 to 180) is required').toFloat(),
    query('radius').optional().isFloat({ min: 0.5, max: 500 }).toFloat(),
    query('maxDistanceKm').optional().isFloat({ min: 0.5, max: 500 }).toFloat(),
    query('categoryId').optional().isInt({ min: 1 }).toInt(),
    query('gender').optional().isIn(['male', 'female', 'unisex']),
    query('condition').optional().isIn(['new', 'like_new', 'good', 'fair']),
    ...paginationRules,
    handleValidationErrors,
  ],

  // ---------- SWAPS ----------
  createSwap: [
    body('receiverId').isInt({ min: 1 }).toInt(),
    body('senderItemId').isInt({ min: 1 }).toInt(),
    body('receiverItemId').isInt({ min: 1 }).toInt(),
    body('message').optional().isString().isLength({ max: 1000 }),
    handleValidationErrors,
  ],
  updateSwapStatus: [
    idParamChain('id'),
    body('status').isIn(['accepted', 'rejected', 'cancelled', 'completed']),
    handleValidationErrors,
  ],

  // ---------- MESSAGES ----------
  sendMessage: [
    idParamChain('id'),
    body('message').optional({ checkFalsy: false }).isString().isLength({ max: 5000 }),
    body('attachmentUrl').optional({ checkFalsy: true }).isString(),
    handleValidationErrors,
  ],

  // ---------- REVIEWS ----------
  createReview: [
    body('swapRequestId').isInt({ min: 1 }).toInt(),
    body('revieweeId').isInt({ min: 1 }).toInt(),
    body('rating').isInt({ min: 1, max: 5 }).toInt(),
    body('comment').optional().isString().isLength({ max: 2000 }),
    handleValidationErrors,
  ],

  // ---------- REPORTS ----------
  createReport: [
    body('reportedUserId').isInt({ min: 1 }).toInt(),
    body('reportedItemId').optional().isInt({ min: 1 }).toInt(),
    body('reason').isString().isLength({ min: 3, max: 255 }),
    body('description').optional().isString().isLength({ max: 5000 }),
    handleValidationErrors,
  ],

  // ---------- DISPUTES ----------
  createDispute: [
    body('swapRequestId').isInt({ min: 1 }).toInt(),
    body('reason')
      .isIn(['item_not_as_described', 'damaged_item', 'fake_brand', 'missing_item', 'never_shipped', 'other'])
      .withMessage('Invalid dispute reason'),
    body('description').isString().trim().isLength({ min: 5, max: 5000 }),
    handleValidationErrors,
  ],
  resolveDisputeAdmin: [
    idParamChain('id'),
    body('status').isIn([
      'resolved_cancel_swap',
      'resolved_dismissed',
      'resolved_warning_issued',
      'resolved_block_user',
    ]),
    body('resolutionNotes').optional().isString().isLength({ max: 5000 }),
    body('blockUserId').optional({ nullable: true }).isInt({ min: 1 }).toInt(),
    handleValidationErrors,
  ],

  // ---------- NOTIFICATIONS / DEVICES ----------
  deviceRegister: [
    body('expoPushToken').isString().trim().isLength({ min: 10, max: 255 }),
    body('installationId').isString().trim().isLength({ min: 4, max: 100 }),
    body('platform').optional().isIn(['android', 'ios', 'web']),
    body('allowGeneralNotifications').optional().isBoolean().toBoolean(),
    handleValidationErrors,
  ],
  deviceLogout: [
    body('installationId').optional().isString().trim().isLength({ min: 4, max: 100 }),
    body('expoPushToken').optional().isString().trim().isLength({ min: 10, max: 255 }),
    handleValidationErrors,
  ],

  // ---------- ADMIN ----------
  adminUserStatus: [
    idParamChain('id'),
    body('status').isIn(['active', 'blocked']),
    handleValidationErrors,
  ],
  adminReportStatus: [
    idParamChain('id'),
    body('status').isIn(['pending', 'reviewed', 'resolved']),
    body('adminNotes').optional().isString().isLength({ max: 5000 }),
    handleValidationErrors,
  ],
  adminUserNotification: [
    body('userId').isInt({ min: 1 }).toInt(),
    body('title').isString().trim().isLength({ min: 1, max: 150 }),
    body('message').isString().trim().isLength({ min: 1, max: 2000 }),
    handleValidationErrors,
  ],
  adminRoleNotification: [
    body('role').isIn(['user', 'admin']),
    body('title').isString().trim().isLength({ min: 1, max: 150 }),
    body('message').isString().trim().isLength({ min: 1, max: 2000 }),
    handleValidationErrors,
  ],
  adminGeneralNotification: [
    body('title').isString().trim().isLength({ min: 1, max: 150 }),
    body('message').isString().trim().isLength({ min: 1, max: 2000 }),
    handleValidationErrors,
  ],

  // ---------- CATEGORIES ----------
  createCategory: [
    body('name').isString().trim().isLength({ min: 2, max: 100 }),
    body('description').optional().isString().isLength({ max: 500 }),
    body('parentId').optional({ nullable: true, checkFalsy: true }).toInt(),
    body('isActive').optional().isBoolean().toBoolean(),
    handleValidationErrors,
  ],
  updateCategory: [
    idParamChain('id'),
    body('name').optional().isString().trim().isLength({ min: 2, max: 100 }),
    body('description').optional().isString().isLength({ max: 500 }),
    body('parentId').optional({ nullable: true, checkFalsy: true }).toInt(),
    body('isActive').optional().isBoolean().toBoolean(),
    handleValidationErrors,
  ],

  // ---------- ADDRESSES ----------
  createAddress: [
    body('label').optional().isString().isLength({ max: 50 }),
    body('addressLine1').isString().isLength({ min: 3, max: 255 }),
    body('addressLine2').optional().isString().isLength({ max: 255 }),
    body('city').isString().isLength({ min: 2, max: 100 }),
    body('state').optional().isString().isLength({ max: 100 }),
    body('postalCode').optional().isString().isLength({ max: 20 }),
    body('country').isString().isLength({ min: 2, max: 100 }),
    body('isDefault').optional().isBoolean().toBoolean(),
    handleValidationErrors,
  ],

  paginationRules,
  idParamRule,
  idParamChain,
  handleValidationErrors,
};

module.exports = validators;
