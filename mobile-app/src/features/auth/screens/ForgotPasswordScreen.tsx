import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { authService } from '../services/auth.service';
import { Typography } from '@/theme/typography';

const BRAND_OLIVE = '#475841';
const BG_WARM = '#FAF9F5';
const BORDER_LIGHT = '#ECE8E1';
const TEXT_DARK = '#1C1917';
const TEXT_MUTED = '#706C66';
const SAGE_BLOB = '#EAF0E8';

export const ForgotPasswordScreen: React.FC = () => {
  const router = useRouter();

  // 4 Steps matching Screens 3, 4, 5, 6
  const [step, setStep] = useState<'email' | 'otp' | 'reset' | 'success'>('email');
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState<string[]>(['', '', '', '', '', '']);
  const [resetToken, setResetToken] = useState<string | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resendCooldown, setResendCooldown] = useState(59);
  const [focusedField, setFocusedField] = useState<string | null>(null);

  const otpInputRefs = useRef<any[]>([]);

  useEffect(() => {
    let timer: any = null;
    if (resendCooldown > 0) {
      timer = setInterval(() => {
        setResendCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
      }, 1000);
    }
    return () => {
      if (timer) clearInterval(timer);
    };
  }, [resendCooldown]);

  // Step 1: Send Reset Code (Screen 3)
  const handleRequestOtp = async () => {
    setError(null);
    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setError('Please enter your account email address.');
      return;
    }

    try {
      setIsLoading(true);
      await authService.forgotPassword(trimmedEmail);
      setStep('otp');
      setResendCooldown(59);
    } catch (err: any) {
      setError(err?.message || 'Could not send reset code.');
    } finally {
      setIsLoading(false);
    }
  };

  // Step 2: Handle OTP input
  const handleOtpDigitChange = (index: number, value: string) => {
    const sanitized = value.replace(/\D/g, '');
    const newOtp = [...otp];

    if (sanitized.length > 1) {
      const digits = sanitized.slice(0, 6).split('');
      for (let i = 0; i < 6; i++) {
        newOtp[i] = digits[i] || '';
      }
      setOtp(newOtp);
      const focusIndex = Math.min(digits.length, 5);
      otpInputRefs.current[focusIndex]?.focus();
      return;
    }

    newOtp[index] = sanitized;
    setOtp(newOtp);

    if (sanitized && index < 5) {
      otpInputRefs.current[index + 1]?.focus();
    }
  };

  const handleOtpKeyPress = (index: number, key: string) => {
    if (key === 'Backspace' && !otp[index] && index > 0) {
      otpInputRefs.current[index - 1]?.focus();
    }
  };

  // Step 2: Verify OTP (Screen 4)
  const handleVerifyOtp = async () => {
    setError(null);
    const code = otp.join('');
    if (code.length !== 6) {
      setError('Please enter the 6-digit verification code.');
      return;
    }

    try {
      setIsLoading(true);
      const res = await authService.verifyResetOtp(email.trim(), code);
      setResetToken(res.resetToken);
      setStep('reset');
    } catch (err: any) {
      setError(err?.message || 'Invalid or expired verification code.');
    } finally {
      setIsLoading(false);
    }
  };

  // Step 3: Reset Password (Screen 5)
  const handleResetPassword = async () => {
    setError(null);
    if (newPassword.length < 8) {
      setError('New password must be at least 8 characters long.');
      return;
    }
    if (!confirmPassword) {
      setError('Please confirm your new password.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Passwords do not match. Please ensure both passwords match.');
      return;
    }

    try {
      setIsLoading(true);
      if (!resetToken) {
        throw new Error('Reset session expired. Please request a new code.');
      }
      await authService.resetPassword(resetToken, newPassword);
      // Transition to Screen 6 (Success)
      setStep('success');
    } catch (err: any) {
      setError(err?.message || 'Password reset failed. Please check your credentials.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleResendCode = async () => {
    if (resendCooldown > 0) return;
    try {
      await authService.forgotPassword(email.trim());
      setResendCooldown(59);
      Alert.alert('Code Resent', 'A fresh verification code was emailed to you.');
    } catch (err: any) {
      setError(err?.message || 'Could not resend code.');
    }
  };

  const formatTimer = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  };

  // Password requirement checks (for Screen 5)
  const hasMinChars = newPassword.length >= 8;
  const hasNumber = /\d/.test(newPassword);
  const hasCapital = /[A-Z]/.test(newPassword);

  return (
    <View style={styles.container}>
      <StatusBar style="dark" />
      <SafeAreaView edges={['top', 'bottom']} style={styles.safeArea}>
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          automaticallyAdjustKeyboardInsets={true}
        >
          {/* Top Nav (hidden on success screen) */}
          {step !== 'success' && (
            <View style={styles.topNav}>
              <TouchableOpacity
                style={styles.backButton}
                onPress={() => {
                  if (step === 'reset') {
                    setStep('otp');
                  } else if (step === 'otp') {
                    setStep('email');
                  } else if (router.canGoBack()) {
                    router.back();
                  } else {
                    router.replace('/login');
                  }
                }}
                hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
              >
                <Ionicons name="arrow-back" size={20} color={TEXT_DARK} />
              </TouchableOpacity>
            </View>
          )}

          {/* SCREEN 3: FORGOT PASSWORD (Enter Email) */}
          {step === 'email' && (
            <View>
              {/* Heading */}
              <View style={styles.headingSection}>
                <Text style={styles.screenTitle}>Forgot Password?</Text>
                <Text style={styles.screenSubtitle}>
                  Enter your email address and we'll send you a reset link
                </Text>
              </View>

              {/* Graphic: Soft green circle with flying envelope & paper plane */}
              <View style={styles.graphicCenterContainer}>
                <View style={styles.mailGraphicBlob}>
                  <Ionicons name="mail" size={44} color={BRAND_OLIVE} />
                  <Ionicons name="paper-plane" size={18} color={BRAND_OLIVE} style={styles.planeIcon} />
                  <View style={styles.dashedCurve} />
                </View>
              </View>

              {/* Error Banner */}
              {error ? (
                <View style={styles.errorBanner}>
                  <Ionicons name="alert-circle" size={17} color="#D9383A" />
                  <Text style={styles.errorText}>{error}</Text>
                </View>
              ) : null}

              {/* Form Input */}
              <View style={styles.formContainer}>
                <View
                  style={[
                    styles.inputCapsule,
                    focusedField === 'email' && styles.inputCapsuleFocused,
                  ]}
                >
                  <Ionicons
                    name="mail-outline"
                    size={18}
                    color={focusedField === 'email' ? BRAND_OLIVE : '#8E8A83'}
                    style={styles.fieldIcon}
                  />
                  <TextInput
                    style={styles.textInput}
                    value={email}
                    onChangeText={(text) => {
                      setEmail(text);
                      if (error) setError(null);
                    }}
                    onFocus={() => setFocusedField('email')}
                    onBlur={() => setFocusedField(null)}
                    placeholder="Email Address"
                    placeholderTextColor="#9E9B95"
                    autoCapitalize="none"
                    autoCorrect={false}
                    keyboardType="email-address"
                    returnKeyType="done"
                    onSubmitEditing={handleRequestOtp}
                  />
                </View>

                {/* Send Reset Link Button */}
                <TouchableOpacity
                  style={[styles.actionButton, isLoading && styles.actionButtonDisabled]}
                  onPress={handleRequestOtp}
                  activeOpacity={0.88}
                  disabled={isLoading}
                >
                  {isLoading ? (
                    <View style={styles.loadingRow}>
                      <ActivityIndicator size="small" color="#FFFFFF" />
                      <Text style={styles.actionButtonText}>Sending Link…</Text>
                    </View>
                  ) : (
                    <Text style={styles.actionButtonText}>Send Reset Link</Text>
                  )}
                </TouchableOpacity>

                {/* Back to Login Footer */}
                <TouchableOpacity
                  style={styles.backToLoginCenter}
                  onPress={() => router.replace('/login')}
                  hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                >
                  <Text style={styles.backToLoginText}>Back to Login</Text>
                </TouchableOpacity>
              </View>
            </View>
          )}

          {/* SCREEN 4: VERIFY OTP (Forgot Password OTP) */}
          {step === 'otp' && (
            <View>
              {/* Heading */}
              <View style={styles.headingSection}>
                <Text style={styles.screenTitle}>Verify OTP</Text>
                <Text style={styles.screenSubtitle}>
                  Enter the 6-digit code sent to your email address
                </Text>
              </View>

              {/* Graphic: Shield Badge */}
              <View style={styles.graphicCenterContainer}>
                <View style={styles.shieldBlob}>
                  <View style={styles.sparkleTopLeft} />
                  <View style={styles.sparkleTopRight} />
                  <Ionicons name="shield-checkmark" size={44} color={BRAND_OLIVE} />
                </View>
              </View>

              {/* Error Banner */}
              {error ? (
                <View style={styles.errorBanner}>
                  <Ionicons name="alert-circle" size={17} color="#D9383A" />
                  <Text style={styles.errorText}>{error}</Text>
                </View>
              ) : null}

              {/* 6 OTP Boxes */}
              <View style={styles.otpBoxesRow}>
                {otp.map((digit, i) => (
                  <TextInput
                    key={i}
                    ref={(el) => {
                      otpInputRefs.current[i] = el;
                    }}
                    style={[
                      styles.otpBox,
                      digit.length > 0 && styles.otpBoxFilled,
                    ]}
                    value={digit}
                    onChangeText={(val) => handleOtpDigitChange(i, val)}
                    onKeyPress={({ nativeEvent: { key } }) => handleOtpKeyPress(i, key)}
                    keyboardType="number-pad"
                    maxLength={1}
                    selectTextOnFocus
                    textAlign="center"
                  />
                ))}
              </View>

              {/* Resend Timer */}
              <View style={styles.resendRow}>
                {resendCooldown > 0 ? (
                  <Text style={styles.resendTimerText}>
                    Resend Code in {formatTimer(resendCooldown)}
                  </Text>
                ) : (
                  <TouchableOpacity onPress={handleResendCode} activeOpacity={0.7}>
                    <Text style={styles.resendActiveText}>Resend Code</Text>
                  </TouchableOpacity>
                )}
              </View>

              {/* Verify CTA Button */}
              <TouchableOpacity
                style={[
                  styles.actionButton,
                  (isLoading || otp.join('').length !== 6) && styles.actionButtonDisabled,
                ]}
                onPress={handleVerifyOtp}
                activeOpacity={0.88}
                disabled={isLoading || otp.join('').length !== 6}
              >
                {isLoading ? (
                  <View style={styles.loadingRow}>
                    <ActivityIndicator size="small" color="#FFFFFF" />
                    <Text style={styles.actionButtonText}>Verifying…</Text>
                  </View>
                ) : (
                  <Text style={styles.actionButtonText}>Verify</Text>
                )}
              </TouchableOpacity>

              {/* Back to Login Footer */}
              <TouchableOpacity
                style={styles.backToLoginCenter}
                onPress={() => router.replace('/login')}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                <Text style={styles.backToLoginText}>Back to Login</Text>
              </TouchableOpacity>
            </View>
          )}

          {/* SCREEN 5: RESET PASSWORD */}
          {step === 'reset' && (
            <View>
              {/* Heading */}
              <View style={styles.headingSection}>
                <Text style={styles.screenTitle}>Reset Password</Text>
                <Text style={styles.screenSubtitle}>Enter your new password</Text>
              </View>

              {/* Error Banner */}
              {error ? (
                <View style={styles.errorBanner}>
                  <Ionicons name="alert-circle" size={17} color="#D9383A" />
                  <Text style={styles.errorText}>{error}</Text>
                </View>
              ) : null}

              {/* Password Inputs */}
              <View style={styles.formContainer}>
                {/* New Password */}
                <View
                  style={[
                    styles.inputCapsule,
                    focusedField === 'newPassword' && styles.inputCapsuleFocused,
                  ]}
                >
                  <Ionicons
                    name="lock-closed-outline"
                    size={18}
                    color={focusedField === 'newPassword' ? BRAND_OLIVE : '#8E8A83'}
                    style={styles.fieldIcon}
                  />
                  <TextInput
                    style={styles.textInput}
                    value={newPassword}
                    onChangeText={(text) => {
                      setNewPassword(text);
                      if (error) setError(null);
                    }}
                    onFocus={() => setFocusedField('newPassword')}
                    onBlur={() => setFocusedField(null)}
                    placeholder="New Password"
                    placeholderTextColor="#9E9B95"
                    secureTextEntry={!showNewPassword}
                    autoCapitalize="none"
                    autoCorrect={false}
                    autoComplete="new-password"
                    returnKeyType="next"
                  />
                  <TouchableOpacity
                    onPress={() => setShowNewPassword(!showNewPassword)}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  >
                    <Ionicons
                      name={showNewPassword ? 'eye-off-outline' : 'eye-outline'}
                      size={19}
                      color="#8E8A83"
                    />
                  </TouchableOpacity>
                </View>

                {/* Confirm New Password */}
                <View
                  style={[
                    styles.inputCapsule,
                    focusedField === 'confirmPassword' && styles.inputCapsuleFocused,
                  ]}
                >
                  <Ionicons
                    name="lock-closed-outline"
                    size={18}
                    color={focusedField === 'confirmPassword' ? BRAND_OLIVE : '#8E8A83'}
                    style={styles.fieldIcon}
                  />
                  <TextInput
                    style={styles.textInput}
                    value={confirmPassword}
                    onChangeText={(text) => {
                      setConfirmPassword(text);
                      if (error) setError(null);
                    }}
                    onFocus={() => setFocusedField('confirmPassword')}
                    onBlur={() => setFocusedField(null)}
                    placeholder="Confirm New Password"
                    placeholderTextColor="#9E9B95"
                    secureTextEntry={!showConfirmPassword}
                    autoCapitalize="none"
                    autoCorrect={false}
                    autoComplete="new-password"
                    returnKeyType="done"
                    onSubmitEditing={handleResetPassword}
                  />
                  <TouchableOpacity
                    onPress={() => setShowConfirmPassword(!showConfirmPassword)}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  >
                    <Ionicons
                      name={showConfirmPassword ? 'eye-off-outline' : 'eye-outline'}
                      size={19}
                      color="#8E8A83"
                    />
                  </TouchableOpacity>
                </View>

                {/* Checklist (Screen 5) */}
                <View style={styles.checklistContainer}>
                  <View style={styles.checkItem}>
                    <Ionicons
                      name="checkmark-circle"
                      size={16}
                      color={hasMinChars ? BRAND_OLIVE : '#C7C2B8'}
                    />
                    <Text
                      style={[
                        styles.checkText,
                        hasMinChars && styles.checkTextActive,
                      ]}
                    >
                      At least 8 characters
                    </Text>
                  </View>

                  <View style={styles.checkItem}>
                    <Ionicons
                      name="checkmark-circle"
                      size={16}
                      color={hasNumber ? BRAND_OLIVE : '#C7C2B8'}
                    />
                    <Text
                      style={[
                        styles.checkText,
                        hasNumber && styles.checkTextActive,
                      ]}
                    >
                      Include a number
                    </Text>
                  </View>

                  <View style={styles.checkItem}>
                    <Ionicons
                      name="checkmark-circle"
                      size={16}
                      color={hasCapital ? BRAND_OLIVE : '#C7C2B8'}
                    />
                    <Text
                      style={[
                        styles.checkText,
                        hasCapital && styles.checkTextActive,
                      ]}
                    >
                      Include a capital letter
                    </Text>
                  </View>
                </View>

                {/* Reset Password Button */}
                <TouchableOpacity
                  style={[styles.actionButton, isLoading && styles.actionButtonDisabled]}
                  onPress={handleResetPassword}
                  activeOpacity={0.88}
                  disabled={isLoading}
                >
                  {isLoading ? (
                    <View style={styles.loadingRow}>
                      <ActivityIndicator size="small" color="#FFFFFF" />
                      <Text style={styles.actionButtonText}>Resetting…</Text>
                    </View>
                  ) : (
                    <Text style={styles.actionButtonText}>Reset Password</Text>
                  )}
                </TouchableOpacity>
              </View>
            </View>
          )}

          {/* SCREEN 6: PASSWORD RESET SUCCESSFULLY! */}
          {step === 'success' && (
            <View style={styles.successContainer}>
              {/* Large Checkmark Badge Graphic */}
              <View style={styles.successBlob}>
                <View style={styles.successSparkleTop} />
                <View style={styles.successSparkleLeft} />
                <View style={styles.successCircleBadge}>
                  <Ionicons name="checkmark" size={38} color="#FFFFFF" />
                </View>
              </View>

              {/* Title & Subtitle */}
              <Text style={styles.successTitle}>Password Reset Successfully!</Text>
              <Text style={styles.successSubtitle}>
                Your password has been reset successfully. You can now login with your new password.
              </Text>

              {/* Go to Login Button */}
              <TouchableOpacity
                style={[styles.actionButton, styles.successButton]}
                onPress={() => router.replace('/login')}
                activeOpacity={0.88}
              >
                <Text style={styles.actionButtonText}>Go to Login</Text>
              </TouchableOpacity>
            </View>
          )}
        </ScrollView>
      </SafeAreaView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: BG_WARM,
  },
  safeArea: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 24,
    paddingTop: 8,
    paddingBottom: 36,
  },
  topNav: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
    height: 48,
  },
  backButton: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headingSection: {
    marginBottom: 20,
  },
  screenTitle: {
    fontFamily: Typography.fontFamily.brand,
    fontSize: 26,
    fontWeight: '700',
    color: TEXT_DARK,
    letterSpacing: -0.3,
    marginBottom: 6,
  },
  screenSubtitle: {
    fontSize: 13,
    color: TEXT_MUTED,
    lineHeight: 18,
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FDF2F2',
    borderWidth: 1,
    borderColor: '#F9D7D7',
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginBottom: 16,
    gap: 8,
  },
  errorText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
    color: '#D9383A',
    lineHeight: 16,
  },
  graphicCenterContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: 22,
  },
  mailGraphicBlob: {
    width: 130,
    height: 130,
    borderRadius: 65,
    backgroundColor: SAGE_BLOB,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  planeIcon: {
    position: 'absolute',
    top: 24,
    right: 22,
  },
  dashedCurve: {
    position: 'absolute',
    bottom: 26,
    left: 20,
    width: 36,
    height: 18,
    borderTopWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: '#8EA48A',
    borderRadius: 9,
  },
  formContainer: {
    gap: 13,
  },
  inputCapsule: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1.2,
    borderColor: BORDER_LIGHT,
    borderRadius: 20,
    paddingHorizontal: 18,
    height: 52,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.02,
    shadowRadius: 3,
    elevation: 1,
  },
  inputCapsuleFocused: {
    borderColor: BRAND_OLIVE,
    backgroundColor: '#FFFFFF',
  },
  fieldIcon: {
    marginRight: 12,
  },
  textInput: {
    flex: 1,
    fontSize: 14,
    color: TEXT_DARK,
    fontWeight: '400',
  },
  actionButton: {
    backgroundColor: BRAND_OLIVE,
    height: 52,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
    shadowColor: BRAND_OLIVE,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.24,
    shadowRadius: 8,
    elevation: 3,
  },
  actionButtonDisabled: {
    opacity: 0.65,
  },
  actionButtonText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
  loadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  backToLoginCenter: {
    alignItems: 'center',
    marginTop: 18,
  },
  backToLoginText: {
    fontSize: 13,
    color: TEXT_MUTED,
    fontWeight: '500',
  },
  shieldBlob: {
    width: 130,
    height: 130,
    borderRadius: 65,
    backgroundColor: SAGE_BLOB,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  sparkleTopLeft: {
    position: 'absolute',
    top: 22,
    left: 20,
    width: 8,
    height: 2.5,
    backgroundColor: '#A0B29E',
    borderRadius: 2,
    transform: [{ rotate: '-45deg' }],
  },
  sparkleTopRight: {
    position: 'absolute',
    top: 22,
    right: 20,
    width: 8,
    height: 2.5,
    backgroundColor: '#A0B29E',
    borderRadius: 2,
    transform: [{ rotate: '45deg' }],
  },
  otpBoxesRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 10,
    marginVertical: 18,
  },
  otpBox: {
    width: 46,
    height: 52,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: BORDER_LIGHT,
    fontSize: 20,
    fontWeight: '700',
    color: TEXT_DARK,
    textAlign: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.03,
    shadowRadius: 2,
    elevation: 1,
  },
  otpBoxFilled: {
    borderColor: BRAND_OLIVE,
    backgroundColor: '#FAFBF9',
  },
  resendRow: {
    alignItems: 'center',
    marginBottom: 20,
  },
  resendTimerText: {
    fontSize: 13,
    color: TEXT_MUTED,
  },
  resendActiveText: {
    fontSize: 13,
    color: BRAND_OLIVE,
    fontWeight: '700',
  },
  checklistContainer: {
    gap: 8,
    paddingHorizontal: 4,
    marginVertical: 4,
  },
  checkItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  checkText: {
    fontSize: 12.5,
    color: '#9E988F',
  },
  checkTextActive: {
    color: '#3A3632',
    fontWeight: '500',
  },
  successContainer: {
    alignItems: 'center',
    paddingTop: 36,
  },
  successBlob: {
    width: 140,
    height: 140,
    borderRadius: 70,
    backgroundColor: SAGE_BLOB,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 26,
    position: 'relative',
  },
  successSparkleTop: {
    position: 'absolute',
    top: 18,
    right: 28,
    width: 10,
    height: 2.5,
    backgroundColor: '#98AC96',
    borderRadius: 2,
    transform: [{ rotate: '50deg' }],
  },
  successSparkleLeft: {
    position: 'absolute',
    top: 36,
    left: 20,
    width: 10,
    height: 2.5,
    backgroundColor: '#98AC96',
    borderRadius: 2,
    transform: [{ rotate: '-40deg' }],
  },
  successCircleBadge: {
    width: 66,
    height: 66,
    borderRadius: 33,
    backgroundColor: BRAND_OLIVE,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: BRAND_OLIVE,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.28,
    shadowRadius: 8,
    elevation: 4,
  },
  successTitle: {
    fontFamily: Typography.fontFamily.brand,
    fontSize: 24,
    fontWeight: '700',
    color: TEXT_DARK,
    textAlign: 'center',
    marginBottom: 10,
  },
  successSubtitle: {
    fontSize: 13.5,
    color: TEXT_MUTED,
    textAlign: 'center',
    lineHeight: 19,
    maxWidth: 270,
    marginBottom: 32,
  },
  successButton: {
    width: '100%',
  },
});
