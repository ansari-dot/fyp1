'use strict';

const router = require('express').Router();
const authController = require('../controllers/authController');
const validators = require('../utils/validators');
const { authenticate } = require('../middleware/authMiddleware');
const { authLimiter, strictLimiter } = require('../middleware/rateLimiter');
const passport = require('passport');

router.post('/register', authLimiter, validators.register, authController.register);
router.post('/login', authLimiter, validators.login, authController.login);
router.post('/logout', authenticate, authController.logout);

// Google OAuth (short-lived opaque code redirect -> POST exchange)
router.get('/google', authLimiter, passport.authenticate('google', { scope: ['openid', 'email', 'profile'] }));
router.get(
  '/google/callback',
  authLimiter,
  passport.authenticate('google', { session: false, failureRedirect: '/login' }),
  authController.googleCallback
);
router.post('/google/exchange', strictLimiter, validators.googleExchange, authController.googleExchange);

// OTP email verification (pre-signup, validated & strictly rate-limited)
router.post('/verify-otp', strictLimiter, validators.verifyOtp, authController.verifyOtp);
router.post('/resend-otp', strictLimiter, validators.resendOtp, authController.resendOtp);

router.post('/forgot-password', strictLimiter, validators.forgotPassword, authController.forgotPassword);
router.post('/verify-reset-otp', strictLimiter, validators.verifyResetOtp, authController.verifyResetOtp);
router.post('/reset-password', strictLimiter, validators.resetPassword, authController.resetPassword);
router.get('/verify-email/:token', validators.verifyEmail, authController.verifyEmail);
router.post('/resend-verification', strictLimiter, authenticate, authController.resendVerification);

router.post('/refresh', authLimiter, authController.refresh);
router.post('/change-password', authenticate, validators.changePassword, authController.changePassword);
router.get('/me', authenticate, authController.me);
router.get('/sessions', authenticate, authController.listSessions);
router.delete('/sessions/:id', authenticate, validators.sessionIdParam, authController.revokeSession);

module.exports = router;
