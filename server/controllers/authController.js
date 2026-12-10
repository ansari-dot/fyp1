'use strict';

const authService = require('../services/authService');
const env = require('../config/env');
const { success, asyncHandler } = require('../utils/response');

const register = asyncHandler(async (req, res) => {
  const result = await authService.register(req.body);
  return success(res, 201, result, 'OTP sent. Please verify your email to complete registration.');
});

const login = asyncHandler(async (req, res) => {
  const { email, password, installationId } = req.body;
  const result = await authService.login(email, password, { installationId });
  return success(res, 200, result, 'Login successful.');
});

const logout = asyncHandler(async (req, res) => {
  const { refreshToken, allDevices } = req.body || {};
  await authService.logoutSession(req.user.id, {
    sessionId: req.sessionId || null,
    refreshToken: refreshToken || null,
    allDevices: Boolean(allDevices),
  });
  return success(res, 200, null, 'Logged out.');
});

const verifyOtp = asyncHandler(async (req, res) => {
  const { email, otp, installationId } = req.body;
  const result = await authService.verifyOtp(email, otp, { installationId });
  return success(res, 201, result, 'Email verified. Account created successfully.');
});

const resendOtp = asyncHandler(async (req, res) => {
  const { email } = req.body;
  await authService.resendOtp(email);
  return success(res, 200, null, 'OTP resent to your email.');
});

const verifyEmail = asyncHandler(async (req, res) => {
  const user = await authService.verifyEmail(req.params.token);
  return success(res, 200, user, 'Email verified successfully.');
});

const resendVerification = asyncHandler(async (req, res) => {
  await authService.resendVerification(req.user.id);
  return success(res, 200, null, 'Verification email resent.');
});

const forgotPassword = asyncHandler(async (req, res) => {
  await authService.forgotPassword(req.body.email);
  return success(res, 200, null, 'If an account exists, a reset OTP was sent.');
});

const verifyResetOtp = asyncHandler(async (req, res) => {
  const result = await authService.verifyResetOtp(req.body.email, req.body.otp);
  return success(res, 200, result, 'OTP verified. You can now reset your password.');
});

const resetPassword = asyncHandler(async (req, res) => {
  await authService.resetPassword(req.body.token, req.body.password);
  return success(res, 200, null, 'Password reset successfully.');
});

const refresh = asyncHandler(async (req, res) => {
  const { refreshToken, installationId } = req.body || {};
  if (!refreshToken || typeof refreshToken !== 'string') {
    return res.status(400).json({ success: false, message: 'refreshToken required.' });
  }
  const result = await authService.refreshAccessToken(refreshToken, { installationId });
  return success(res, 200, result, 'Token refreshed.');
});

const changePassword = asyncHandler(async (req, res) => {
  const { currentPassword, newPassword } = req.body;
  await authService.changePassword(req.user.id, currentPassword, newPassword);
  return success(res, 200, null, 'Password changed successfully.');
});

const me = asyncHandler(async (req, res) => {
  return success(res, 200, req.user.toJSON(), 'Current user.');
});

const listSessions = asyncHandler(async (req, res) => {
  const sessions = await authService.listActiveSessions(req.user.id, req.sessionId);
  return success(res, 200, sessions, 'Active sessions fetched.');
});

const revokeSession = asyncHandler(async (req, res) => {
  await authService.revokeSession(req.user.id, req.params.id);
  return success(res, 200, { revoked: true }, 'Session revoked.');
});

const googleCallback = asyncHandler(async (req, res) => {
  if (!req.user) {
    return res.redirect(`${env.clientUrl}/login?error=Google authentication failed`);
  }

  const code = authService.createGoogleExchangeCode(req.user.id);
  const redirectUrl = new URL(`${env.clientUrl}/auth/success`);
  redirectUrl.searchParams.set('code', code);
  res.redirect(redirectUrl.toString());
});

const googleExchange = asyncHandler(async (req, res) => {
  const { code, installationId } = req.body;
  const result = await authService.exchangeGoogleCode(code, { installationId });
  return success(res, 200, result, 'Google authentication successful.');
});

module.exports = {
  register,
  login,
  logout,
  verifyOtp,
  resendOtp,
  verifyEmail,
  resendVerification,
  forgotPassword,
  verifyResetOtp,
  resetPassword,
  refresh,
  changePassword,
  me,
  listSessions,
  revokeSession,
  googleCallback,
  googleExchange,
};
