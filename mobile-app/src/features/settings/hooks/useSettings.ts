import { useState, useCallback, useEffect, useMemo } from 'react';
import { useRouter } from 'expo-router';
import { appDialog } from '@/components/OverlayProvider';
import { SettingsMenuItemConfig, SettingsUser } from '../types/settings.types';
import { SETTINGS_MENU_ITEMS, SETTINGS_USER } from '../constants/settings.constants';
import { SettingsService } from '../services/settings.service';

export const useSettings = () => {
  const router = useRouter();
  const [user, setUser] = useState<SettingsUser>(SETTINGS_USER);
  const [isLogoutModalVisible, setIsLogoutModalVisible] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  const menuItems = useMemo<SettingsMenuItemConfig[]>(() => {
    return SETTINGS_MENU_ITEMS;
  }, []);

  useEffect(() => {
    SettingsService.getUserProfile().then(setUser);
  }, []);

  const handleProfilePress = useCallback(() => {
    router.push('/profile-detail');
  }, [router]);

  const handleBackPress = useCallback(() => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/profile');
    }
  }, [router]);

  const handleMenuItemPress = useCallback(
    (item: SettingsMenuItemConfig) => {
      if (item.id === 'login') {
        router.push('/login');
        return;
      }

      if (item.id === 'logout') {
        setIsLogoutModalVisible(true);
        return;
      }

      if (item.route) {
        if (item.id === 'edit-profile') {
          router.push('/profile-detail');
        } else if (item.id === 'location-radius') {
          router.push('/location-settings');
        } else if (item.id === 'recommendation-prefs') {
          router.push('/recommendation-settings');
        } else if (item.id === 'my-listings') {
          router.push('/listings');
        } else if (item.id === 'my-swaps') {
          router.push('/my-swaps');
        } else if (item.id === 'disputes') {
          router.push('/disputes');
        } else if (item.id === 'saved-items') {
          router.push({ pathname: '/profile', params: { tab: 'saved' } });
        } else if (item.id === 'notifications') {
          router.push('/notifications');
        } else if (item.id === 'privacy-security') {
          router.push('/privacy');
        } else if (item.id === 'help-support') {
          router.push('/help');
        } else {
          appDialog.info(item.title, `Opening ${item.title}...`);
        }
      }
    },
    [router]
  );

  const confirmLogout = useCallback(async () => {
    try {
      setIsLoggingOut(true);
      const res = await SettingsService.logout();
      if (res.success) {
        setIsLogoutModalVisible(false);
        appDialog.success('Logged Out', 'You have been successfully logged out.', [
          { text: 'OK', onPress: () => router.replace('/login') },
        ]);
      }
    } catch {
      appDialog.error('Error', 'Unable to log out. Please try again.');
    } finally {
      setIsLoggingOut(false);
    }
  }, [router]);

  const cancelLogout = useCallback(() => {
    if (!isLoggingOut) {
      setIsLogoutModalVisible(false);
    }
  }, [isLoggingOut]);

  return {
    user,
    menuItems,
    isLogoutModalVisible,
    isLoggingOut,
    handleBackPress,
    handleProfilePress,
    handleMenuItemPress,
    confirmLogout,
    cancelLogout,
  };
};
