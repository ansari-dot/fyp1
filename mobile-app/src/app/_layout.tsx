import React, { useEffect, useRef, useState } from 'react';
import { DarkTheme, DefaultTheme, ThemeProvider, Stack, usePathname, useRouter } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { Platform, useColorScheme, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { QueryClientProvider } from '@tanstack/react-query';

import { AnimatedSplashOverlay } from '@/components/animated-icon';
import AppTabs from '@/components/app-tabs';
import { OverlayProvider } from '@/components/OverlayProvider';
import { queryClient } from '@/services/query/queryClient';
import { pushNotificationService } from '@/services/notifications/PushNotificationService';
import { socketService } from '@/services/socket/socketService';
import { useAuthStore } from '@/features/auth/store/auth.store';
import { useLocationStore } from '@/services/location/locationStore';

SplashScreen.preventAutoHideAsync();

const PUBLIC_ROUTES = new Set(['/', '/login', '/signup', '/forgot-password']);

export function resolveNotificationHref(data: Record<string, any> | null | undefined): any {
  if (!data) return null;
  if (data.route) return data.route;
  if (data.disputeId) {
    return { pathname: '/dispute-detail', params: { id: String(data.disputeId) } };
  }
  if (data.conversationId) {
    return { pathname: '/conversation', params: { id: String(data.conversationId) } };
  }
  if (data.itemId) {
    return { pathname: '/item-detail', params: { id: String(data.itemId) } };
  }
  if (data.swapId || data.swapRequestId) {
    return { pathname: '/my-swaps', params: { swapId: String(data.swapId || data.swapRequestId) } };
  }
  if (data.screen) {
    const screen = String(data.screen).toLowerCase();
    if (screen === 'messages' || screen === 'chat') return '/chat';
    if (screen === 'swaps' || screen === 'my-swaps') return '/my-swaps';
    if (screen === 'disputes') return '/disputes';
    if (screen === 'item' || screen === 'item-detail') {
      return { pathname: '/item-detail', params: { id: String(data.itemId || data.id) } };
    }
    if (screen === 'notifications') return '/notifications';
  }
  return null;
}

export default function TabLayout() {
  const colorScheme = useColorScheme();
  const router = useRouter();
  const pathname = usePathname();
  const isInitialized = useAuthStore((s) => s.isInitialized);
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const accessToken = useAuthStore((s) => s.accessToken);
  const onboardingCompleted = useAuthStore((s) => s.user?.onboardingCompleted);
  const authUser = useAuthStore((s) => s.user);
  const hasUser = useAuthStore((s) => Boolean(s.user));
  const [pendingNotificationHref, setPendingNotificationHref] = useState<any>(null);
  const lastRedirectRef = useRef<string | null>(null);
  const lastSyncedTokenRef = useRef<string | null>(null);

  useEffect(() => {
    // 1. Initialize persistent auth session (SecureStore)
    void useAuthStore.getState().initAuth();

    // 2. Register device push token
    void pushNotificationService.registerForPushNotificationsAsync();

    // 3. Queue external push notification deep-links until auth state is initialized & authenticated
    pushNotificationService.setupNotificationListeners((data) => {
      const target = resolveNotificationHref(data);
      if (target) {
        setPendingNotificationHref(target);
      }
    });

    return () => {
      pushNotificationService.cleanupListeners();
    };
  }, []);

  // Connect socket & sync device token once per authenticated accessToken
  useEffect(() => {
    if (!isInitialized || !isAuthenticated || !accessToken) {
      lastSyncedTokenRef.current = null;
      return;
    }
    void socketService.connect();
    if (lastSyncedTokenRef.current !== accessToken) {
      lastSyncedTokenRef.current = accessToken;
      void pushNotificationService.syncOnAuthLogin(accessToken);
    }
  }, [accessToken, isAuthenticated, isInitialized]);

  // Hydrate persisted location & radius preferences once per user session,
  // and automatically capture GPS location for filters on login unless a manual city is saved.
  useEffect(() => {
    if (!isInitialized) return;
    let cancelled = false;
    void (async () => {
      const locStore = useLocationStore.getState();
      await locStore.hydrate(authUser);
      if (cancelled || !isAuthenticated || !authUser?.id || onboardingCompleted === false) {
        return;
      }
      if (useLocationStore.getState().locationSource !== 'manual') {
        await useLocationStore.getState().useCurrentGpsLocation({
          syncBackend: false,
          silent: true,
        });
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authUser?.id, isAuthenticated, isInitialized, onboardingCompleted]);

  // Centralized protected-route and onboarding redirect once auth initialization finishes
  useEffect(() => {
    if (!isInitialized) return;

    let targetRoute: string | null = null;
    if (!isAuthenticated) {
      if (!PUBLIC_ROUTES.has(pathname)) {
        targetRoute = '/login';
      }
    } else if (hasUser && onboardingCompleted === false && pathname !== '/onboarding' && pathname !== '/') {
      targetRoute = '/onboarding';
    } else if (hasUser && onboardingCompleted === true && pathname === '/onboarding') {
      targetRoute = '/';
    }

    if (targetRoute && lastRedirectRef.current !== `${pathname}->${targetRoute}`) {
      lastRedirectRef.current = `${pathname}->${targetRoute}`;
      router.replace(targetRoute as any);
    } else if (!targetRoute) {
      lastRedirectRef.current = null;
    }
  }, [hasUser, isAuthenticated, isInitialized, onboardingCompleted, pathname, router]);

  // Flush queued notification deep-links strictly when authenticated & onboarded
  useEffect(() => {
    if (!isInitialized || !isAuthenticated || !pendingNotificationHref) return;
    if (onboardingCompleted === false) return;
    const target = pendingNotificationHref;
    setPendingNotificationHref(null);
    router.push(target);
  }, [isAuthenticated, isInitialized, onboardingCompleted, pendingNotificationHref, router]);

  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
          <OverlayProvider>
            <View style={{ flex: 1 }}>
              <AnimatedSplashOverlay />
              <Stack
                screenOptions={{
                  headerShown: false,
                  gestureEnabled: true,
                  animation: 'default',
                }}
              />
              {Platform.OS !== 'web' && <AppTabs />}
            </View>
          </OverlayProvider>
        </ThemeProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}
