import { Platform, Linking } from 'react-native';
import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';
import Constants from 'expo-constants';
import { Asset } from 'expo-asset';
import * as FileSystem from 'expo-file-system/legacy';
import * as Crypto from 'expo-crypto';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { apiClient } from '../api/apiClient';

const STORAGE_KEYS = {
  INSTALLATION_ID: '@rewearx_installation_id',
  EXPO_PUSH_TOKEN: '@rewearx_expo_push_token',
  PERMISSION_REQUESTED: '@rewearx_push_perm_requested',
};

// Configure how incoming notifications are presented when the app is in the foreground
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
    priority: Notifications.AndroidNotificationPriority.MAX,
  }),
});

class PushNotificationService {
  private isInitialized = false;
  private cachedToken: string | null = null;
  private hasLoggedRemoteNote = false;
  private isRegistering = false;
  private notificationReceivedSubscription: Notifications.EventSubscription | null = null;
  private notificationResponseSubscription: Notifications.EventSubscription | null = null;
  private pushTokenSubscription: Notifications.EventSubscription | null = null;

  public isValidExpoPushToken(token: unknown): token is string {
    return (
      typeof token === 'string' &&
      (token.startsWith('ExponentPushToken[') || token.startsWith('ExpoPushToken['))
    );
  }

  /**
   * Generates or retrieves a persistent installation UUID for this app install.
   */
  public async getInstallationId(): Promise<string> {
    try {
      const existing = await AsyncStorage.getItem(STORAGE_KEYS.INSTALLATION_ID);
      if (existing) return existing;

      const newId = Crypto.randomUUID();
      await AsyncStorage.setItem(STORAGE_KEYS.INSTALLATION_ID, newId);
      return newId;
    } catch {
      return Crypto.randomUUID();
    }
  }

  /**
   * Sets up Android notification channels for sound, vibration, and priority.
   */
  public async setupAndroidChannels(): Promise<void> {
    if (Platform.OS !== 'android') return;

    await Notifications.setNotificationChannelAsync('default', {
      name: 'Default Notifications',
      importance: Notifications.AndroidImportance.MAX,
      vibrationPattern: [0, 250, 250, 250],
      lightColor: '#2D4A3E',
      sound: 'default',
      enableVibrate: true,
      showBadge: true,
    });

    await Notifications.setNotificationChannelAsync('account-updates', {
      name: 'Account & Swap Updates',
      description: 'Notifications for swap proposals, acceptances, and messages',
      importance: Notifications.AndroidImportance.MAX,
      vibrationPattern: [0, 250, 250, 250],
      lightColor: '#2D4A3E',
      sound: 'default',
      enableVibrate: true,
      showBadge: true,
    });

    await Notifications.setNotificationChannelAsync('general-announcements', {
      name: 'General Announcements',
      description: 'Public community updates, sustainability tips, and announcements',
      importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 250],
      lightColor: '#2D4A3E',
      sound: 'default',
      showBadge: true,
    });
  }

  /**
   * Requests notification permissions and registers device with Expo & backend.
   */
  public async registerForPushNotificationsAsync(authToken?: string): Promise<string | null> {
    if (this.isRegistering) {
      return this.cachedToken;
    }
    this.isRegistering = true;
    try {
      // 1. Android notification channels
      await this.setupAndroidChannels();

      // 2. Physical device check (remote push notifications require a physical device)
      if (!Device.isDevice) {
        console.log('[PushService] Must use physical device for remote push notifications.');
        return null;
      }

      // 3. Check existing permission
      const { status: existingStatus } = await Notifications.getPermissionsAsync();
      let finalStatus = existingStatus;

      if (existingStatus !== 'granted') {
        const { status } = await Notifications.requestPermissionsAsync();
        finalStatus = status;
        await AsyncStorage.setItem(STORAGE_KEYS.PERMISSION_REQUESTED, 'true');
      }

      if (finalStatus !== 'granted') {
        console.log('[PushService] Push notification permission not granted.');
        return null;
      }

      // 4. Retrieve EAS project ID if available and valid UUID format
      const rawProjectId =
        Constants?.expoConfig?.extra?.eas?.projectId ??
        Constants?.easConfig?.projectId;

      const isValidUuid =
        typeof rawProjectId === 'string' &&
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(rawProjectId);

      if (!isValidUuid) {
        if (!this.hasLoggedRemoteNote) {
          this.hasLoggedRemoteNote = true;
          console.log(
            '[PushService] Remote push token note: Running in Expo Go or EAS project not yet linked. ' +
              'Local push notifications, lock screen alerts, sounds, and deep linking are fully operational.'
          );
        }
        return null;
      }

      try {
        const pushTokenData = await Notifications.getExpoPushTokenAsync({ projectId: rawProjectId });
        const token = pushTokenData.data;
        this.cachedToken = token;
        await AsyncStorage.setItem(STORAGE_KEYS.EXPO_PUSH_TOKEN, token);

        // 5. Register with backend
        await this.syncDeviceWithBackend(token, authToken);

        return token;
      } catch {
        if (!this.hasLoggedRemoteNote) {
          this.hasLoggedRemoteNote = true;
          console.log(
            '[PushService] Remote push token note: Running in Expo Go or EAS project not yet linked. ' +
              'Local push notifications, lock screen alerts, sounds, and deep linking are fully operational.'
          );
        }
        return null;
      }
    } finally {
      this.isRegistering = false;
    }
  }

  /**
   * Syncs the device push token and installation ID with the backend.
   */
  public async syncDeviceWithBackend(token: string, authToken?: string): Promise<boolean> {
    try {
      if (!this.isValidExpoPushToken(token)) {
        await AsyncStorage.removeItem(STORAGE_KEYS.EXPO_PUSH_TOKEN).catch(() => {});
        return false;
      }
      const installationId = await this.getInstallationId();

      await apiClient.post(
        '/notifications/devices/register',
        {
          expoPushToken: token,
          platform: Platform.OS,
          installationId,
          allowGeneralNotifications: true,
        },
        authToken
          ? { headers: { Authorization: `Bearer ${authToken}` }, skipAuth: true }
          : {}
      );

      console.log('[PushService] Device registered successfully with backend.');
      return true;
    } catch (err: any) {
      console.warn(`[PushService] Backend registration error: ${err?.message}`);
      return false;
    }
  }

  /**
   * Called after user logs in to link current installation to the user account.
   */
  public async syncOnAuthLogin(authToken: string): Promise<void> {
    const token = this.cachedToken || (await AsyncStorage.getItem(STORAGE_KEYS.EXPO_PUSH_TOKEN));
    if (this.isValidExpoPushToken(token)) {
      await this.syncDeviceWithBackend(token, authToken);
    } else {
      if (token) {
        await AsyncStorage.removeItem(STORAGE_KEYS.EXPO_PUSH_TOKEN).catch(() => {});
        this.cachedToken = null;
      }
      await this.registerForPushNotificationsAsync(authToken);
    }
  }

  /**
   * Called on logout to unlink current device installation while preserving general notifications.
   */
  public async syncOnAuthLogout(authToken?: string): Promise<void> {
    try {
      const tokenToUse = authToken || (await apiClient.getAccessToken());
      if (!tokenToUse) {
        return;
      }

      const installationId = await this.getInstallationId();
      await apiClient.post(
        '/notifications/devices/logout',
        { installationId },
        { headers: { Authorization: `Bearer ${tokenToUse}` }, skipAuth: true }
      );

      console.log('[PushService] Device successfully unlinked from account on logout.');
    } catch (err: any) {
      console.warn(`[PushService] Device logout sync error: ${err?.message}`);
    }
  }

  /**
   * Opens device settings if permission was permanently denied.
   */
  public openAppSettings(): void {
    if (Platform.OS === 'ios') {
      Linking.openURL('app-settings:');
    } else {
      Linking.openSettings();
    }
  }

  /**
   * Resolves the local file URI for the ReWearX logo so iOS can render it as a rich media attachment.
   * UNNotificationAttachment requires a file:// URI ending with a recognized extension (.png).
   * Note: In Expo Go, native attachment sandboxing is restricted by iOS.
   */
  public async getLogoAttachmentUri(): Promise<string | null> {
    try {
      const isExpoGo =
        Constants.appOwnership === 'expo' ||
        (Constants as any).executionEnvironment === 'storeClient';

      // In Expo Go, iOS blocks UNNotificationAttachment to bundler assets
      if (isExpoGo) {
        return null;
      }

      const asset = Asset.fromModule(require('@/assets/images/logo.png'));
      if (!asset.localUri) {
        await asset.downloadAsync();
      }

      const sourceUri = asset.localUri;
      if (!sourceUri) return null;

      // If already a local file ending with .png
      if (sourceUri.startsWith('file://') && sourceUri.toLowerCase().endsWith('.png')) {
        return sourceUri;
      }

      // Ensure asset is copied to a permanent cache file with .png extension
      const cacheDir = FileSystem.cacheDirectory;
      if (cacheDir) {
        const targetUri = `${cacheDir}rewearx_notification_logo.png`;
        const fileInfo = await FileSystem.getInfoAsync(targetUri);
        if (!fileInfo.exists) {
          await FileSystem.copyAsync({
            from: sourceUri,
            to: targetUri,
          });
        }
        return targetUri;
      }

      return null;
    } catch {
      return null;
    }
  }

  /**
   * Schedules a local notification for testing lock-screen, background, and banner appearance.
   * If delaySeconds is 0, delivers immediately.
   * Gracefully falls back to standard notification if the device OS rejects media attachments.
   */
  public async sendTestNotification(
    delaySeconds = 3,
    customTitle?: string,
    customBody?: string,
    customSubtitle?: string
  ): Promise<boolean> {
    try {
      const { status } = await Notifications.requestPermissionsAsync();
      if (status !== 'granted') {
        console.warn('[PushService] Push permission not granted for test notification.');
        return false;
      }

      const title = customTitle || '🎉 ReWearX Swap Match!';
      const subtitle = customSubtitle || 'ReWearX Marketplace';
      const body = customBody || 'Ayesha K. accepted your swap request for the Zara Knit Sweater!';
      const data = { route: '/my-swaps', screen: 'swaps' };
      const trigger: Notifications.NotificationTriggerInput =
        delaySeconds > 0
          ? {
              type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL as const,
              seconds: delaySeconds,
            }
          : null;

      // 1. Attempt with rich ReWearX logo attachment (iOS Rich Notifications in production / dev builds)
      const logoUri = await this.getLogoAttachmentUri();
      if (logoUri && logoUri.startsWith('file://')) {
        try {
          await Notifications.scheduleNotificationAsync({
            content: {
              title,
              subtitle,
              body,
              data,
              sound: 'default',
              attachments: [
                {
                  identifier: 'rewearx-logo',
                  url: logoUri,
                  type: 'image/png',
                  hideThumbnail: false,
                },
              ],
            },
            trigger,
          });
          return true;
        } catch (attachErr: any) {
          console.log('[PushService] Note: Rich attachment skipped by OS, delivering standard banner:', attachErr?.message);
        }
      }

      // 2. Guaranteed Delivery: Schedule standard notification (always succeeds)
      await Notifications.scheduleNotificationAsync({
        content: {
          title,
          subtitle,
          body,
          data,
          sound: 'default',
        },
        trigger,
      });

      return true;
    } catch (err: any) {
      console.warn(`[PushService] Failed to schedule test notification: ${err?.message}`);
      return false;
    }
  }

  /**
   * Retrieves the current push token if available.
   */
  public async getPushToken(): Promise<string | null> {
    if (this.cachedToken) return this.cachedToken;
    return AsyncStorage.getItem(STORAGE_KEYS.EXPO_PUSH_TOKEN);
  }

  /**
   * Sets up notification listeners for foreground reception and tap responses (deep-linking).
   */
  public setupNotificationListeners(navigationHandler?: (data: Record<string, any>) => void): void {
    if (this.isInitialized) return;
    this.isInitialized = true;

    // 1. Foreground listener
    this.notificationReceivedSubscription = Notifications.addNotificationReceivedListener(
      (notification) => {
        console.log('[PushService] Foreground notification received:', notification.request.content.title);
      }
    );

    // 2. Tap / Response listener
    this.notificationResponseSubscription = Notifications.addNotificationResponseReceivedListener(
      (response) => {
        const data = response.notification.request.content.data || {};
        console.log('[PushService] Notification tapped with payload:', data);
        if (navigationHandler) {
          navigationHandler(data);
        }
      }
    );

    // 3. Cold-start check (app was completely closed and opened via notification tap)
    if (Platform.OS !== 'web' && typeof Notifications.getLastNotificationResponseAsync === 'function') {
      Notifications.getLastNotificationResponseAsync()
        .then((response) => {
          if (response && navigationHandler) {
            const data = response.notification.request.content.data || {};
            console.log('[PushService] Cold-start notification response detected:', data);
            navigationHandler(data);
          }
        })
        .catch(() => {});
    }

    // 4. Token refresh listener (native device token rotation -> resolve Expo push token cleanly)
    if (typeof Notifications.addPushTokenListener === 'function') {
      this.pushTokenSubscription = Notifications.addPushTokenListener(async (tokenObj) => {
        const candidate = tokenObj?.data;
        if (this.isValidExpoPushToken(candidate)) {
          if (candidate === this.cachedToken) return;
          this.cachedToken = candidate;
          await AsyncStorage.setItem(STORAGE_KEYS.EXPO_PUSH_TOKEN, candidate).catch(() => {});
          await this.syncDeviceWithBackend(candidate);
          return;
        }
        // Native APNs/FCM token rotated; attempt to obtain updated Expo push token if EAS is configured
        await this.registerForPushNotificationsAsync();
      });
    }
  }

  /**
   * Cleanup listeners on unmount.
   */
  public cleanupListeners(): void {
    if (this.notificationReceivedSubscription) {
      this.notificationReceivedSubscription.remove();
      this.notificationReceivedSubscription = null;
    }
    if (this.notificationResponseSubscription) {
      this.notificationResponseSubscription.remove();
      this.notificationResponseSubscription = null;
    }
    if (this.pushTokenSubscription) {
      this.pushTokenSubscription.remove();
      this.pushTokenSubscription = null;
    }
    this.isInitialized = false;
  }
}

export const pushNotificationService = new PushNotificationService();
