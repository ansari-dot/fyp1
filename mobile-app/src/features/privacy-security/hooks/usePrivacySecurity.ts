import { useCallback, useEffect, useState } from 'react';
import { Alert } from 'react-native';
import { useRouter } from 'expo-router';
import { useAuthStore } from '@/features/auth/store/auth.store';
import { authService } from '@/features/auth/services/auth.service';
import { PrivacySettingsState } from '../types/privacy-security.types';
import {
  ActiveSessionInfo,
  PrivacySecurityService,
} from '../services/privacy-security.service';

export const usePrivacySecurity = () => {
  const router = useRouter();
  const [settings, setSettings] = useState<PrivacySettingsState>({
    isProfilePublic: true,
    showDistance: true,
    readReceipts: true,
    twoFactorEnabled: false,
  });
  const [sessions, setSessions] = useState<ActiveSessionInfo[]>([]);
  const [isPasswordModalVisible, setIsPasswordModalVisible] = useState(false);
  const [isDeleteModalVisible, setIsDeleteModalVisible] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  const loadSecurityData = useCallback(async () => {
    try {
      const [privacyRes, sessionsRes] = await Promise.all([
        PrivacySecurityService.getSettings(),
        PrivacySecurityService.getActiveSessions().catch(() => []),
      ]);
      setSettings(privacyRes);
      setSessions(sessionsRes);
    } catch {
      // keep existing UI state cleanly
    }
  }, []);

  useEffect(() => {
    void loadSecurityData();
  }, [loadSecurityData]);

  const handleBack = useCallback(() => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/settings');
    }
  }, [router]);

  const toggleSetting = useCallback(
    async (key: keyof Omit<PrivacySettingsState, 'twoFactorEnabled'>) => {

      const prevValue = settings[key];
      const nextValue = !prevValue;
      setSettings((prev) => ({ ...prev, [key]: nextValue }));

      try {
        await PrivacySecurityService.updateSettings({ [key]: nextValue });
      } catch (err: any) {
        setSettings((prev) => ({ ...prev, [key]: prevValue }));
        Alert.alert('Update Failed', err?.message || 'Unable to update privacy setting.');
      }
    },
    [settings]
  );

  const handleChangePassword = useCallback(
    async (currentPass: string, newPass: string) => {
      setIsLoading(true);
      try {
        await PrivacySecurityService.changePassword(currentPass, newPass);
        setIsPasswordModalVisible(false);
        Alert.alert(
          'Password Updated',
          'Your password was updated and all active sessions were rotated. Please log in again.',
          [
            {
              text: 'OK',
              onPress: () => {
                void authService.clearSession().then(() => {
                  useAuthStore.getState().setUser(null);
                  router.replace('/login');
                });
              },
            },
          ]
        );
      } catch (err: any) {
        Alert.alert('Error', err?.message || 'Unable to update password.');
      } finally {
        setIsLoading(false);
      }
    },
    [router]
  );

  const handleDeleteAccount = useCallback(
    async (password?: string) => {
      setIsLoading(true);
      try {
        await PrivacySecurityService.deleteAccount(password);
        await authService.clearSession();
        useAuthStore.getState().setUser(null);
        setIsDeleteModalVisible(false);
        Alert.alert(
          'Account Deleted',
          'Your ReWearX account has been deactivated and personal details removed.',
          [{ text: 'OK', onPress: () => router.replace('/login') }]
        );
      } catch (err: any) {
        Alert.alert('Delete Failed', err?.message || 'Unable to delete account.');
      } finally {
        setIsLoading(false);
      }
    },
    [router]
  );

  const handleInspectSessions = useCallback(() => {
    const otherSessions = sessions.filter((s) => !s.isCurrent);
    if (sessions.length === 0) {
      Alert.alert('Active Sessions', 'No session records returned.');
      return;
    }

    const actions: { text: string; style?: 'default' | 'cancel' | 'destructive'; onPress?: () => void }[] =
      [];
    if (otherSessions.length > 0) {
      actions.push({
        text: `Revoke ${otherSessions.length} Other Session(s)`,
        style: 'destructive',
        onPress: async () => {
          await Promise.all(
            otherSessions.map((s) => PrivacySecurityService.revokeSession(s.id).catch(() => {}))
          );
          await loadSecurityData();
          Alert.alert('Sessions Revoked', 'All other device sessions have been signed out.');
        },
      });
    }
    actions.push({ text: 'Close', style: 'cancel' });

    Alert.alert(
      'Active Device Sessions',
      `You currently have ${sessions.length} active session(s) signed in.`,
      actions
    );
  }, [loadSecurityData, sessions]);

  return {
    settings,
    sessions,
    isPasswordModalVisible,
    setIsPasswordModalVisible,
    isDeleteModalVisible,
    setIsDeleteModalVisible,
    isLoading,
    handleBack,
    toggleSetting,
    handleChangePassword,
    handleDeleteAccount,
    handleInspectSessions,
  };
};
