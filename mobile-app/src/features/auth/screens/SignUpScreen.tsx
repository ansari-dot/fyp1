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
import { useAuthStore } from '../store/auth.store';
import { Typography } from '@/theme/typography';

const BRAND_OLIVE = '#475841';
const BG_WARM = '#FAF9F5';
const BORDER_LIGHT = '#ECE8E1';
const TEXT_DARK = '#1C1917';
const TEXT_MUTED = '#706C66';
const SAGE_BLOB = '#EAF0E8';

export const SignUpScreen: React.FC = () => {
  const router = useRouter();
  const { signUp, verifyOtp, resendOtp, isLoading, error, clearError } = useAuthStore();

  const [step, setStep] = useState<'form' | 'otp'>('form');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [gender, setGender] = useState<'female' | 'male' | 'other' | null>(null);
  const [agreeTerms, setAgreeTerms] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [focusedField, setFocusedField] = useState<string | null>(null);

  // OTP State (6 digits)
  const [otp, setOtp] = useState<string[]>(['', '', '', '', '', '']);
  const [isVerifying, setIsVerifying] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(59);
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

  const handleRegisterSubmit = async () => {
    clearError();
    setLocalError(null);

    const trimmedName = fullName.trim();
    const trimmedEmail = email.trim();

    if (!trimmedName) {
      setLocalError('Please enter your full name.');
      return;
    }
    if (!trimmedEmail) {
      setLocalError('Please enter your email address.');
      return;
    }
    if (password.length < 8) {
      setLocalError('Password must be at least 8 characters long.');
      return;
    }
    if (!confirmPassword) {
      setLocalError('Please confirm your password.');
      return;
    }
    if (password !== confirmPassword) {
      setLocalError('Passwords do not match. Please ensure both passwords match.');
      return;
    }
    if (!gender) {
      setLocalError('Please select your gender.');
      return;
    }
    if (!agreeTerms) {
      setLocalError('Please agree to the Terms & Conditions and Privacy Policy.');
      return;
    }

    try {
      await signUp({
        name: trimmedName,
        email: trimmedEmail,
        password,
        gender,
      });

      // Transition to OTP verification step
      setStep('otp');
      setResendCooldown(59);
    } catch (err: any) {
      // Error handled by store
    }
  };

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

    // Auto advance to next input box
    if (sanitized && index < 5) {
      otpInputRefs.current[index + 1]?.focus();
    }
  };

  const handleOtpKeyPress = (index: number, key: string) => {
    if (key === 'Backspace' && !otp[index] && index > 0) {
      otpInputRefs.current[index - 1]?.focus();
    }
  };

  const handleVerifyOtp = async () => {
    clearError();
    setLocalError(null);

    const code = otp.join('');
    if (code.length !== 6) {
      setLocalError('Please enter the complete 6-digit verification code.');
      return;
    }

    setIsVerifying(true);
    try {
      const verifiedUser = await verifyOtp(email, code);
      if (verifiedUser && verifiedUser.onboardingCompleted === false) {
        router.replace('/onboarding');
      } else {
        router.replace('/');
      }
    } catch (err: any) {
      // Error handled by store
    } finally {
      setIsVerifying(false);
    }
  };

  const handleResendCode = async () => {
    if (resendCooldown > 0) return;
    try {
      await resendOtp(email);
      setResendCooldown(59);
      Alert.alert('Code Resent', 'A fresh 6-digit verification code was emailed to you.');
    } catch (err: any) {
      // Error handled by store
    }
  };

  const formatTimer = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  };

  const displayError = localError || error;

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
          {/* Top Navigation Row */}
          <View style={styles.topNav}>
            <TouchableOpacity
              style={styles.backButton}
              onPress={() => {
                if (step === 'otp') {
                  setStep('form');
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

            {/* Botanical Leaf Art on Top Right (Screen 2) */}
            {step === 'form' && (
              <View style={styles.botanicalContainer}>
                <View style={styles.botanicalBlob}>
                  <Ionicons name="leaf" size={26} color={BRAND_OLIVE} style={styles.leafIcon} />
                </View>
              </View>
            )}
          </View>

          {/* STEP 1: CREATE ACCOUNT FORM (Screen 2 in Image) */}
          {step === 'form' ? (
            <View>
              {/* Heading */}
              <View style={styles.headingSection}>
                <Text style={styles.screenTitle}>Create Account</Text>
                <Text style={styles.screenSubtitle}>
                  Join ReWearX and be part of a greener tomorrow
                </Text>
              </View>

              {/* Error Banner */}
              {displayError ? (
                <View style={styles.errorBanner}>
                  <Ionicons name="alert-circle" size={17} color="#D9383A" />
                  <Text style={styles.errorText}>{displayError}</Text>
                </View>
              ) : null}

              {/* Inputs Form */}
              <View style={styles.formContainer}>
                {/* Full Name */}
                <View
                  style={[
                    styles.inputCapsule,
                    focusedField === 'fullName' && styles.inputCapsuleFocused,
                  ]}
                >
                  <Ionicons
                    name="person-outline"
                    size={18}
                    color={focusedField === 'fullName' ? BRAND_OLIVE : '#8E8A83'}
                    style={styles.fieldIcon}
                  />
                  <TextInput
                    style={styles.textInput}
                    value={fullName}
                    onChangeText={(text) => {
                      setFullName(text);
                      if (displayError) setLocalError(null);
                    }}
                    onFocus={() => setFocusedField('fullName')}
                    onBlur={() => setFocusedField(null)}
                    placeholder="Full Name"
                    placeholderTextColor="#9E9B95"
                    autoCapitalize="words"
                    returnKeyType="next"
                  />
                </View>

                {/* Email Address */}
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
                      if (displayError) setLocalError(null);
                    }}
                    onFocus={() => setFocusedField('email')}
                    onBlur={() => setFocusedField(null)}
                    placeholder="Email Address"
                    placeholderTextColor="#9E9B95"
                    autoCapitalize="none"
                    autoCorrect={false}
                    autoComplete="email"
                    keyboardType="email-address"
                    returnKeyType="next"
                  />
                </View>

                {/* Password */}
                <View
                  style={[
                    styles.inputCapsule,
                    focusedField === 'password' && styles.inputCapsuleFocused,
                  ]}
                >
                  <Ionicons
                    name="lock-closed-outline"
                    size={18}
                    color={focusedField === 'password' ? BRAND_OLIVE : '#8E8A83'}
                    style={styles.fieldIcon}
                  />
                  <TextInput
                    style={styles.textInput}
                    value={password}
                    onChangeText={(text) => {
                      setPassword(text);
                      if (displayError) setLocalError(null);
                    }}
                    onFocus={() => setFocusedField('password')}
                    onBlur={() => setFocusedField(null)}
                    placeholder="Password"
                    placeholderTextColor="#9E9B95"
                    secureTextEntry={!showPassword}
                    autoCapitalize="none"
                    autoCorrect={false}
                    autoComplete="new-password"
                    returnKeyType="next"
                  />
                  <TouchableOpacity
                    onPress={() => setShowPassword(!showPassword)}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  >
                    <Ionicons
                      name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                      size={19}
                      color="#8E8A83"
                    />
                  </TouchableOpacity>
                </View>

                {/* Confirm Password */}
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
                      if (displayError) setLocalError(null);
                    }}
                    onFocus={() => setFocusedField('confirmPassword')}
                    onBlur={() => setFocusedField(null)}
                    placeholder="Confirm Password"
                    placeholderTextColor="#9E9B95"
                    secureTextEntry={!showConfirmPassword}
                    autoCapitalize="none"
                    autoCorrect={false}
                    autoComplete="new-password"
                    returnKeyType="done"
                    onSubmitEditing={handleRegisterSubmit}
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

                {/* Gender Selection */}
                <View style={styles.genderSection}>
                  <Text style={styles.genderLabel}>Gender</Text>
                  <View style={styles.genderPillsRow}>
                    {(
                      [
                        { label: 'Female', value: 'female' },
                        { label: 'Male', value: 'male' },
                        { label: 'Other', value: 'other' },
                      ] as const
                    ).map((option) => {
                      const isSelected = gender === option.value;
                      return (
                        <TouchableOpacity
                          key={option.value}
                          style={[styles.genderPill, isSelected && styles.genderPillActive]}
                          onPress={() => {
                            setGender(option.value);
                            if (displayError) setLocalError(null);
                          }}
                          activeOpacity={0.85}
                        >
                          <Text
                            style={[
                              styles.genderPillText,
                              isSelected && styles.genderPillTextActive,
                            ]}
                          >
                            {option.label}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </View>

                {/* Terms Agreement Checkbox */}
                <TouchableOpacity
                  style={styles.termsRow}
                  onPress={() => setAgreeTerms(!agreeTerms)}
                  activeOpacity={0.8}
                >
                  <View style={[styles.checkbox, agreeTerms && styles.checkboxActive]}>
                    {agreeTerms && <Ionicons name="checkmark" size={12} color="#FFFFFF" />}
                  </View>
                  <Text style={styles.termsText}>
                    I agree to the <Text style={styles.termsLink}>Terms & Conditions</Text> and{' '}
                    <Text style={styles.termsLink}>Privacy Policy</Text>
                  </Text>
                </TouchableOpacity>

                {/* Create Account CTA */}
                <TouchableOpacity
                  style={[styles.actionButton, isLoading && styles.actionButtonDisabled]}
                  onPress={handleRegisterSubmit}
                  activeOpacity={0.88}
                  disabled={isLoading}
                >
                  {isLoading ? (
                    <View style={styles.loadingRow}>
                      <ActivityIndicator size="small" color="#FFFFFF" />
                      <Text style={styles.actionButtonText}>Creating Account…</Text>
                    </View>
                  ) : (
                    <Text style={styles.actionButtonText}>Create Account</Text>
                  )}
                </TouchableOpacity>

                {/* Footer Switch to Login */}
                <View style={styles.footerRow}>
                  <Text style={styles.footerText}>Already have an account? </Text>
                  <TouchableOpacity
                    onPress={() => (router.canGoBack() ? router.back() : router.replace('/login'))}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                    activeOpacity={0.7}
                  >
                    <Text style={styles.loginLink}>Login</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </View>
          ) : (
            /* STEP 2: VERIFY OTP (Screen 4 in Image) */
            <View>
              {/* Heading */}
              <View style={styles.headingSection}>
                <Text style={styles.screenTitle}>Verify OTP</Text>
                <Text style={styles.screenSubtitle}>
                  Enter the 6-digit code sent to your email address
                </Text>
              </View>

              {/* Center Graphic: Soft Green Blob with Shield Checkmark & Sparkles */}
              <View style={styles.graphicCenterContainer}>
                <View style={styles.shieldBlob}>
                  <View style={styles.sparkleTopLeft} />
                  <View style={styles.sparkleTopRight} />
                  <View style={styles.shieldBadge}>
                    <Ionicons name="shield-checkmark" size={44} color={BRAND_OLIVE} />
                  </View>
                </View>
              </View>

              {/* Error Banner */}
              {displayError ? (
                <View style={styles.errorBanner}>
                  <Ionicons name="alert-circle" size={17} color="#D9383A" />
                  <Text style={styles.errorText}>{displayError}</Text>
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

              {/* Resend Timer Subtext */}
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
                  (isVerifying || otp.join('').length !== 6) && styles.actionButtonDisabled,
                ]}
                onPress={handleVerifyOtp}
                activeOpacity={0.88}
                disabled={isVerifying || otp.join('').length !== 6}
              >
                {isVerifying ? (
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
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
    minHeight: 48,
    position: 'relative',
  },
  backButton: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2,
  },
  botanicalContainer: {
    position: 'absolute',
    top: -12,
    right: -24,
    width: 110,
    height: 90,
    overflow: 'hidden',
  },
  botanicalBlob: {
    width: 100,
    height: 90,
    backgroundColor: SAGE_BLOB,
    borderBottomLeftRadius: 60,
    borderTopLeftRadius: 30,
    alignItems: 'center',
    justifyContent: 'center',
    paddingLeft: 12,
  },
  leafIcon: {
    transform: [{ rotate: '45deg' }],
    opacity: 0.85,
  },
  headingSection: {
    marginBottom: 22,
    marginTop: 4,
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
  genderSection: {
    marginTop: 2,
    marginBottom: 4,
  },
  genderLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: TEXT_MUTED,
    marginBottom: 6,
    marginLeft: 4,
  },
  genderPillsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  genderPill: {
    flex: 1,
    height: 40,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: BORDER_LIGHT,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  genderPillActive: {
    backgroundColor: BRAND_OLIVE,
    borderColor: BRAND_OLIVE,
  },
  genderPillText: {
    fontSize: 13,
    fontWeight: '600',
    color: TEXT_DARK,
  },
  genderPillTextActive: {
    color: '#FFFFFF',
  },
  termsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 4,
    marginBottom: 6,
    paddingHorizontal: 2,
    gap: 10,
  },
  checkbox: {
    width: 18,
    height: 18,
    borderRadius: 4,
    borderWidth: 1.5,
    borderColor: '#C7C2B8',
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxActive: {
    backgroundColor: BRAND_OLIVE,
    borderColor: BRAND_OLIVE,
  },
  termsText: {
    flex: 1,
    fontSize: 12,
    color: '#4A4641',
    lineHeight: 16,
  },
  termsLink: {
    color: BRAND_OLIVE,
    fontWeight: '600',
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
  footerRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 18,
  },
  footerText: {
    fontSize: 13,
    color: TEXT_MUTED,
  },
  loginLink: {
    fontSize: 13,
    color: BRAND_OLIVE,
    fontWeight: '700',
  },
  graphicCenterContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: 24,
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
  shieldBadge: {
    alignItems: 'center',
    justifyContent: 'center',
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
  backToLoginCenter: {
    alignItems: 'center',
    marginTop: 20,
  },
  backToLoginText: {
    fontSize: 13,
    color: TEXT_MUTED,
    fontWeight: '500',
  },
});
