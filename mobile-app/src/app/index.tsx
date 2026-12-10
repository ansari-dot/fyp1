import React from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { HomeScreen } from '@/features/home/screens/HomeScreen';
import { LoginScreen } from '@/features/auth/screens/LoginScreen';
import { OnboardingScreen } from '@/features/onboarding/screens/OnboardingScreen';
import { useAuthStore } from '@/features/auth/store/auth.store';
import { Colors } from '@/theme/colors';

export default function Index() {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const isInitialized = useAuthStore((s) => s.isInitialized);
  const onboardingCompleted = useAuthStore((s) => s.user?.onboardingCompleted);

  // Show neutral loading indicator while checking stored session
  if (!isInitialized) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={Colors.primary} />
      </View>
    );
  }

  // Strict Authentication Guard: Only authenticated users access the app
  if (!isAuthenticated) {
    return <LoginScreen />;
  }

  // Render Onboarding inline at '/' if onboarding is explicitly false, avoiding router loop
  if (onboardingCompleted === false) {
    return <OnboardingScreen />;
  }

  return <HomeScreen />;
}

const styles = StyleSheet.create({
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: Colors.background,
  },
});
