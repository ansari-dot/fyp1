import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  useColorScheme,
  View,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { usePathname, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '@/theme';
import { useAuthStore } from '@/features/auth/store/auth.store';
import { NotificationBadge } from '@/components/NotificationBadge';
import { useUnreadCountsStore } from '@/services/notifications/unreadCounts.store';
import { SellSwapService } from '@/features/sell-swap/services/sell-swap.service';
import { setPendingAIHandoff } from '@/features/sell-swap/services/ai-handoff.store';
import { UploadedPhoto } from '@/features/sell-swap/types/sell-swap.types';

type IconName = keyof typeof Ionicons.glyphMap;

export default function AppTabs() {
  const scheme = useColorScheme();
  const isDark = scheme === 'dark';
  const insets = useSafeAreaInsets();
  const pathname = usePathname();
  const router = useRouter();
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const onboardingCompleted = useAuthStore((s) => s.user?.onboardingCompleted);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const unreadMessages = useUnreadCountsStore((s) => s.unreadMessages);
  const refreshCounts = useUnreadCountsStore((s) => s.refreshCounts);
  const startListening = useUnreadCountsStore((s) => s.startListening);

  useEffect(() => {
    if (!isAuthenticated) return;
    startListening();
    void refreshCounts();
  }, [isAuthenticated, refreshCounts, startListening]);

  const handlePickedAsset = async (asset: ImagePicker.ImagePickerAsset) => {
    const photo: UploadedPhoto = {
      id: `photo-${Date.now()}`,
      source: { uri: asset.uri },
      uri: asset.uri,
      mimeType: asset.mimeType || 'image/jpeg',
      fileName: asset.fileName || `garment-${Date.now()}.jpg`,
      isPrimary: true,
    };
    setIsAnalyzing(true);
    try {
      const analysis = await SellSwapService.analyzePhoto(photo);
      setPendingAIHandoff({ photo, analysis });
      router.push('/swaps');
    } catch (err: any) {
      Alert.alert(
        'AI Analysis Failed',
        err?.message || 'Could not analyze photo right now. You can still fill the form manually.',
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Fill Manually', onPress: () => router.push('/swaps') },
        ]
      );
    } finally {
      setIsAnalyzing(false);
    }
  };

  const launchCamera = async () => {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('Permission Required', 'Camera permission is needed to take a photo.');
      return;
    }
    const res = await ImagePicker.launchCameraAsync({
      mediaTypes: ['images'],
      quality: 0.85,
    });
    if (!res.canceled && res.assets?.[0]) {
      void handlePickedAsset(res.assets[0]);
    }
  };

  const launchGallery = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('Permission Required', 'Gallery permission is needed to select a photo.');
      return;
    }
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.85,
    });
    if (!res.canceled && res.assets?.[0]) {
      void handlePickedAsset(res.assets[0]);
    }
  };

  const handleFloatingAddPress = () => {
    Alert.alert(
      'List an Item with AI',
      'Upload or take a garment photo to auto-extract features.',
      [
        { text: 'Take Photo', onPress: () => void launchCamera() },
        { text: 'Upload from Gallery', onPress: () => void launchGallery() },
        { text: 'Fill Manually', onPress: () => router.push('/swaps') },
        { text: 'Cancel', style: 'cancel' },
      ]
    );
  };

  // Active tab determination across all authenticated routes
  const isHomeActive = pathname === '/';
  const isDiscoverActive = pathname === '/browse';
  const isSwapsActive = pathname === '/swaps';
  const isMessagesActive = pathname === '/chat';
  const isProfileActive =
    pathname === '/profile' ||
    pathname === '/settings' ||
    pathname === '/profile-detail' ||
    pathname === '/listings' ||
    pathname === '/my-swaps' ||
    pathname === '/notifications' ||
    pathname === '/privacy' ||
    pathname === '/help' ||
    pathname === '/location-settings' ||
    pathname === '/recommendation-settings';

  // Tab bar is completely hidden when unauthenticated or on full-screen push routes
  const isTabBarHidden =
    !isAuthenticated ||
    (pathname === '/' && onboardingCompleted === false) ||
    pathname === '/onboarding' ||
    pathname.startsWith('/onboarding') ||
    pathname === '/user-profile' ||
    pathname.startsWith('/user-profile') ||
    pathname === '/disputes' ||
    pathname.startsWith('/disputes') ||
    pathname === '/dispute-detail' ||
    pathname.startsWith('/dispute-detail') ||
    pathname === '/create-dispute' ||
    pathname.startsWith('/create-dispute') ||
    pathname === '/conversation' ||
    pathname.startsWith('/conversation') ||
    pathname === '/item-detail' ||
    pathname.startsWith('/item-detail') ||
    pathname === '/login' ||
    pathname.startsWith('/login') ||
    pathname === '/signup' ||
    pathname.startsWith('/signup') ||
    pathname === '/forgot-password' ||
    pathname.startsWith('/forgot-password');

  if (isTabBarHidden) {
    return null;
  }

  const bottomPadding = Math.max(insets.bottom, 10);
  const barHeight = 50 + bottomPadding;

  const navigateToTab = (href: '/' | '/browse' | '/swaps' | '/chat' | '/profile') => {
    if (pathname === href) return;
    router.navigate(href);
  };

  return (
    <>
      {!isSwapsActive && (
        <Pressable
          onPress={handleFloatingAddPress}
          style={({ pressed }) => [
            styles.floatingAddBtn,
            { bottom: barHeight + 14 },
            pressed && styles.floatingAddPressed,
          ]}
          accessibilityRole="button"
          accessibilityLabel="Add new swap listing"
        >
          <Ionicons name="add" size={26} color={Colors.fabIcon} />
        </Pressable>
      )}

      <View
        style={[
          styles.tabBar,
          {
            height: barHeight,
            paddingBottom: bottomPadding,
            backgroundColor: isDark ? '#1C1917' : Colors.background,
            borderTopColor: isDark ? 'rgba(255, 255, 255, 0.1)' : Colors.border,
          },
        ]}
      >
      <TabButton
        title="Home"
        activeIcon="home"
        inactiveIcon="home-outline"
        isFocused={isHomeActive}
        onPress={() => navigateToTab('/')}
      />

      <TabButton
        title="Discover"
        activeIcon="search"
        inactiveIcon="search-outline"
        isFocused={isDiscoverActive}
        onPress={() => navigateToTab('/browse')}
      />

      <TabButton
        title="Sell/Swap"
        activeIcon="repeat"
        inactiveIcon="repeat-outline"
        isFocused={isSwapsActive}
        onPress={() => navigateToTab('/swaps')}
      />

      <TabButton
        title="Messages"
        activeIcon="chatbubble-ellipses"
        inactiveIcon="chatbubble-ellipses-outline"
        isFocused={isMessagesActive}
        badgeCount={unreadMessages}
        onPress={() => navigateToTab('/chat')}
      />

      <TabButton
        title="Profile"
        activeIcon="person"
        inactiveIcon="person-outline"
        isFocused={isProfileActive}
        onPress={() => navigateToTab('/profile')}
      />
      </View>
      <Modal visible={isAnalyzing} transparent animationType="fade">
        <View
          style={{
            flex: 1,
            backgroundColor: 'rgba(15, 23, 42, 0.72)',
            justifyContent: 'center',
            alignItems: 'center',
            padding: 28,
          }}
        >
          <View
            style={{
              width: '100%',
              maxWidth: 320,
              backgroundColor: isDark ? '#1E293B' : '#FFFFFF',
              borderRadius: 20,
              padding: 28,
              alignItems: 'center',
            }}
          >
            <View
              style={{
                width: 64,
                height: 64,
                borderRadius: 32,
                backgroundColor: isDark ? '#334155' : '#EEF2FF',
                justifyContent: 'center',
                alignItems: 'center',
                marginBottom: 16,
              }}
            >
              <Ionicons name="sparkles" size={28} color={Colors.primary} />
            </View>
            <ActivityIndicator size="large" color={Colors.primary} style={{ marginBottom: 14 }} />
            <Text
              style={{
                fontSize: 17,
                fontWeight: '700',
                color: isDark ? '#F8FAFC' : '#0F172A',
                marginBottom: 6,
                textAlign: 'center',
              }}
            >
              Extracting Features...
            </Text>
            <Text
              style={{
                fontSize: 13,
                color: isDark ? '#94A3B8' : '#64748B',
                textAlign: 'center',
                lineHeight: 19,
              }}
            >
              AI is detecting garment type, color, pattern, and writing your description.
            </Text>
          </View>
        </View>
      </Modal>
    </>
  );
}

interface TabButtonProps {
  title: string;
  activeIcon: IconName;
  inactiveIcon: IconName;
  isFocused: boolean;
  badgeCount?: number;
  onPress: () => void;
}

function TabButton({
  title,
  activeIcon,
  inactiveIcon,
  isFocused,
  badgeCount = 0,
  onPress,
}: TabButtonProps) {
  const scheme = useColorScheme();
  const isDark = scheme === 'dark';

  const activeColor = isDark ? '#FFFFFF' : Colors.text;
  const inactiveColor = Colors.textMuted;

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="tab"
      accessibilityState={{ selected: isFocused }}
      style={({ pressed }) => [
        styles.tabButton,
        pressed && styles.tabButtonPressed,
      ]}
    >
      <View style={{ position: 'relative' }}>
        <Ionicons
          name={isFocused ? activeIcon : inactiveIcon}
          size={22}
          color={isFocused ? activeColor : inactiveColor}
        />
        <NotificationBadge count={badgeCount} />
      </View>
      <Text
        style={[
          styles.tabLabel,
          {
            color: isFocused ? activeColor : inactiveColor,
            fontWeight: isFocused ? '600' : '400',
          },
        ]}
      >
        {title}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  tabBar: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 6,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: -2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 8,
  },
  tabButton: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    height: '100%',
  },
  tabButtonPressed: {
    opacity: 0.6,
  },
  tabLabel: {
    fontSize: 10,
    letterSpacing: -0.2,
    fontFamily: Platform.select({ ios: 'System', default: 'sans-serif' }),
  },
  floatingAddBtn: {
    position: 'absolute',
    right: 20,
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: Colors.fabBg,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: Colors.primaryDark,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.28,
    shadowRadius: 10,
    elevation: 9,
    zIndex: 50,
  },
  floatingAddPressed: {
    transform: [{ scale: 0.94 }],
    opacity: 0.9,
  },
});
