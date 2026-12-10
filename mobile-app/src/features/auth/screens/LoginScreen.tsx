import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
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
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { useAuthStore } from '../store/auth.store';
import { Typography } from '@/theme/typography';

const BRAND_OLIVE = '#475841';
const BG_WARM = '#FAF9F5';
const BORDER_LIGHT = '#ECE8E1';
const TEXT_DARK = '#1C1917';
const TEXT_MUTED = '#706C66';
const SAGE_BLOB = '#EDF2EB';

export const LoginScreen: React.FC = () => {
  const router = useRouter();
  const { signIn, isLoading, error, clearError } = useAuthStore();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [localError, setLocalError] = useState<string | null>(null);
  const [focusedField, setFocusedField] = useState<'email' | 'password' | null>(null);

  // Load saved remember me email if available
  useEffect(() => {
    (async () => {
      try {
        const savedEmail = await AsyncStorage.getItem('@rewearx_remembered_email');
        if (savedEmail) {
          setEmail(savedEmail);
          setRememberMe(true);
        }
      } catch {
        /* ignore */
      }
    })();
  }, []);

  const handleLogin = async () => {
    clearError();
    setLocalError(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setLocalError('Please enter your email address.');
      return;
    }
    if (!password) {
      setLocalError('Please enter your password.');
      return;
    }

    try {
      if (rememberMe) {
        await AsyncStorage.setItem('@rewearx_remembered_email', trimmedEmail);
      } else {
        await AsyncStorage.removeItem('@rewearx_remembered_email');
      }

      const loggedInUser = await signIn(trimmedEmail, password);
      if (loggedInUser && loggedInUser.onboardingCompleted === false) {
        router.replace('/onboarding');
      } else {
        router.replace('/');
      }
    } catch (err: any) {
      // Error handled by store and displayed in UI
    }
  };

  const handleSocialSignIn = (provider: string) => {
    Alert.alert(
      `${provider} Sign-In`,
      `${provider} authentication is configured for mobile production builds.`
    );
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
          {/* Top Section with Brand, Prominent Welcome Copy & Crisp High-Res Banner Side Arch */}
          <View style={styles.topSection}>
            {/* Soft Organic Sage Green Blob Behind Image */}
            <View style={styles.sageBlob} />

            {/* Organic Arch Photo Container (Full-Bleed Top-Right, Tall Editorial Height) */}
            <View style={styles.photoContainer}>
              <Image
                source={require('@/assets/images/banner1.png')}
                style={styles.photoImage}
                resizeMode="cover"
              />
            </View>

            {/* Top-Left Brand & Welcome Copy (Larger typography, natural proportional gap) */}
            <View style={styles.textContainer}>
              <Text style={styles.brandTitle}>ReWearX</Text>
              <Text style={styles.welcomeHeading}>Welcome Back 👋</Text>
              <Text style={styles.welcomeSubtitle}>
                Sign in to continue your sustainable fashion journey
              </Text>
            </View>
          </View>

          {/* Inline Error Banner */}
          {displayError ? (
            <View style={styles.errorBanner}>
              <Ionicons name="alert-circle" size={17} color="#D9383A" />
              <Text style={styles.errorText}>{displayError}</Text>
            </View>
          ) : null}

          {/* Form Fields Container (Centered & Balanced Down the Screen) */}
          <View style={styles.formContainer}>
            {/* Email Address Capsule Input */}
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
              {email.length > 0 && (
                <TouchableOpacity
                  onPress={() => setEmail('')}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  <Ionicons name="close-circle" size={16} color="#9E9B95" />
                </TouchableOpacity>
              )}
            </View>

            {/* Password Capsule Input */}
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
                autoComplete="current-password"
                returnKeyType="done"
                onSubmitEditing={handleLogin}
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

            {/* Remember Me & Forgot Password */}
            <View style={styles.optionsRow}>
              <TouchableOpacity
                style={styles.rememberRow}
                onPress={() => setRememberMe(!rememberMe)}
                activeOpacity={0.8}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <View style={[styles.checkbox, rememberMe && styles.checkboxActive]}>
                  {rememberMe && <Ionicons name="checkmark" size={12} color="#FFFFFF" />}
                </View>
                <Text style={styles.rememberText}>Remember me</Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => router.push('/forgot-password')}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                activeOpacity={0.7}
              >
                <Text style={styles.forgotText}>Forgot Password?</Text>
              </TouchableOpacity>
            </View>

            {/* Login CTA Button */}
            <TouchableOpacity
              style={[styles.loginButton, isLoading && styles.loginButtonDisabled]}
              onPress={handleLogin}
              activeOpacity={0.88}
              disabled={isLoading}
            >
              {isLoading ? (
                <View style={styles.loadingRow}>
                  <ActivityIndicator size="small" color="#FFFFFF" />
                  <Text style={styles.loginButtonText}>Logging in…</Text>
                </View>
              ) : (
                <Text style={styles.loginButtonText}>Login</Text>
              )}
            </TouchableOpacity>

            {/* Divider: or continue with */}
            <View style={styles.dividerRow}>
              <View style={styles.dividerLine} />
              <Text style={styles.dividerText}>or continue with</Text>
              <View style={styles.dividerLine} />
            </View>

            {/* Social Buttons Row */}
            <View style={styles.socialRow}>
              {/* Google Button */}
              <TouchableOpacity
                style={styles.socialCard}
                onPress={() => handleSocialSignIn('Google')}
                activeOpacity={0.8}
              >
                <Ionicons name="logo-google" size={19} color="#EA4335" />
              </TouchableOpacity>

              {/* Apple Button */}
              <TouchableOpacity
                style={styles.socialCard}
                onPress={() => handleSocialSignIn('Apple')}
                activeOpacity={0.8}
              >
                <Ionicons name="logo-apple" size={20} color="#1C1917" />
              </TouchableOpacity>

              {/* Email Button */}
              <TouchableOpacity
                style={styles.socialCard}
                onPress={() => handleSocialSignIn('Email')}
                activeOpacity={0.8}
              >
                <Ionicons name="mail-outline" size={19} color="#1C1917" />
              </TouchableOpacity>
            </View>

            {/* Footer: Don't have an account? Sign Up */}
            <View style={styles.footerRow}>
              <Text style={styles.footerText}>Don't have an account? </Text>
              <TouchableOpacity
                onPress={() => router.push('/signup')}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                activeOpacity={0.7}
              >
                <Text style={styles.signUpLink}>Sign Up</Text>
              </TouchableOpacity>
            </View>
          </View>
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
    flexGrow: 1,
    paddingHorizontal: 24,
    paddingTop: 12,
    paddingBottom: 28,
    justifyContent: 'space-between',
  },
  topSection: {
    position: 'relative',
    minHeight: 275,
    marginBottom: 16,
    paddingTop: 8,
  },
  sageBlob: {
    position: 'absolute',
    top: -6,
    right: -28,
    width: 190,
    height: 285,
    borderRadius: 100,
    backgroundColor: SAGE_BLOB,
    transform: [{ rotate: '-6deg' }],
  },
  photoContainer: {
    position: 'absolute',
    top: 0,
    right: -24,
    width: 175,
    height: 270,
    borderTopLeftRadius: 90,
    borderBottomLeftRadius: 90,
    borderBottomRightRadius: 28,
    borderTopRightRadius: 0,
    overflow: 'hidden',
    backgroundColor: '#E2EBE0',
    shadowColor: '#000',
    shadowOffset: { width: -3, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 10,
    elevation: 4,
  },
  photoImage: {
    width: '100%',
    height: '100%',
  },
  textContainer: {
    paddingRight: 145,
    paddingTop: 6,
  },
  brandTitle: {
    fontFamily: Typography.fontFamily.brand,
    fontSize: 29,
    fontWeight: '700',
    color: TEXT_DARK,
    letterSpacing: -0.5,
    marginBottom: 22,
  },
  welcomeHeading: {
    fontFamily: Typography.fontFamily.brand,
    fontSize: 28,
    fontWeight: '700',
    color: TEXT_DARK,
    letterSpacing: -0.4,
    marginBottom: 10,
    lineHeight: 34,
  },
  welcomeSubtitle: {
    fontSize: 14.5,
    color: TEXT_MUTED,
    lineHeight: 21,
    maxWidth: 185,
    fontWeight: '400',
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
    gap: 15,
  },
  inputCapsule: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1.2,
    borderColor: BORDER_LIGHT,
    borderRadius: 20,
    paddingHorizontal: 18,
    height: 54,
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
  optionsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 4,
    marginBottom: 4,
    paddingHorizontal: 4,
  },
  rememberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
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
  rememberText: {
    fontSize: 13,
    color: '#4A4641',
  },
  forgotText: {
    fontSize: 13,
    color: '#3A3632',
    fontWeight: '500',
  },
  loginButton: {
    backgroundColor: BRAND_OLIVE,
    height: 54,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 6,
    shadowColor: BRAND_OLIVE,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.24,
    shadowRadius: 8,
    elevation: 3,
  },
  loginButtonDisabled: {
    opacity: 0.65,
  },
  loginButtonText: {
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
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 22,
    marginBottom: 16,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: '#EAE5DC',
  },
  dividerText: {
    fontSize: 11.5,
    color: '#9C978F',
    fontWeight: '500',
    marginHorizontal: 12,
  },
  socialRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 16,
  },
  socialCard: {
    width: 60,
    height: 52,
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
    borderWidth: 1.2,
    borderColor: BORDER_LIGHT,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.02,
    shadowRadius: 3,
    elevation: 1,
  },
  footerRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 24,
    marginBottom: 8,
  },
  footerText: {
    fontSize: 13,
    color: TEXT_MUTED,
  },
  signUpLink: {
    fontSize: 13,
    color: BRAND_OLIVE,
    fontWeight: '700',
  },
});
