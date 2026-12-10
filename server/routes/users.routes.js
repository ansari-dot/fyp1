'use strict';

const router = require('express').Router();
const userController = require('../controllers/userController');
const validators = require('../utils/validators');
const { authenticate } = require('../middleware/authMiddleware');
const { uploadSingle } = require('../middleware/uploadMiddleware');

// Self
router.get('/me', authenticate, userController.getMe);
router.put('/me', authenticate, validators.updateProfile, userController.updateMe);
router.delete('/me', authenticate, validators.deleteAccount, userController.deleteMe);
router.post('/me/avatar', authenticate, uploadSingle('image'), userController.uploadProfileImage);

// Preferences & Onboarding
router.get('/me/preferences', authenticate, userController.getMyPreferences);
router.put(
  '/me/preferences',
  authenticate,
  validators.updatePreferences,
  userController.updateMyPreferences
);
router.post(
  '/me/onboarding',
  authenticate,
  validators.onboarding,
  userController.completeOnboarding
);

// Privacy Settings
router.get('/me/privacy', authenticate, userController.getMyPrivacy);
router.put('/me/privacy', authenticate, validators.updatePrivacy, userController.updateMyPrivacy);

// Blocking
router.get('/me/blocked', authenticate, userController.listBlocked);
router.post('/:id/block', authenticate, validators.blockUser, userController.blockUser);
router.delete('/:id/block', authenticate, validators.idParamRule('id'), userController.unblockUser);

// Addresses
router.get('/me/addresses', authenticate, userController.listAddresses);
router.post('/me/addresses', authenticate, validators.createAddress, userController.addAddress);
router.delete('/me/addresses/:id', authenticate, validators.idParamRule('id'), userController.deleteAddress);

// Public
router.get('/:id', authenticate, validators.idParamRule('id'), userController.getById);
router.get('/:id/reviews', validators.idParamRule('id'), userController.getUserReviews);

module.exports = router;
