import React, { useEffect, useState } from 'react';
import {
  Alert,
  FlatList,
  RefreshControl,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { NotificationsHeader } from '../components/NotificationsHeader';
import { NotificationRow } from '../components/NotificationRow';
import { useNotifications } from '../hooks/useNotifications';
import { NotificationItem } from '../types/notifications.types';
import { pushNotificationService } from '@/services/notifications/PushNotificationService';
import { Colors } from '@/theme/colors';
import { Spacing } from '@/theme/spacing';

export const NotificationsScreen: React.FC = () => {
  const {
    notifications,
    unreadCount,
    isRefreshing,
    refreshNotifications,
    handleBack,
    handleNotificationPress,
    handleMarkAllAsRead,
  } = useNotifications();

  const [pushToken, setPushToken] = useState<string | null>(null);
  const [countdown, setCountdown] = useState<number | null>(null);

  useEffect(() => {
    pushNotificationService.getPushToken().then((token) => {
      if (token) setPushToken(token);
    });
  }, []);

  const handleTestLockScreenPush = async () => {
    setCountdown(3);
    const success = await pushNotificationService.sendTestNotification(
      3,
      '🎉 New Swap Match!',
      'Ayesha K. accepted your swap request for the Zara Knit Sweater!',
      'ReWearX Marketplace'
    );

    if (success) {
      Alert.alert(
        '🔔 Push Scheduled (3 Seconds)',
        'Lock your iPhone right now or swipe up to your Home Screen! The push notification banner with the ReWearX logo will pop up in 3 seconds.',
        [{ text: 'Got it, locking now!' }]
      );
    } else {
      Alert.alert(
        'Permission Needed',
        'Please allow notification permissions in your iOS Settings to receive push alerts.'
      );
    }

    const timer = setInterval(() => {
      setCountdown((prev) => {
        if (prev === null || prev <= 1) {
          clearInterval(timer);
          return null;
        }
        return prev - 1;
      });
    }, 1000);
  };

  const handleInstantForegroundPush = async () => {
    await pushNotificationService.sendTestNotification(
      0,
      '💬 New Message from Hamza R.',
      'Sounds good! Let us meet at the nearby mall for the swap.',
      'ReWearX Chat'
    );
  };

  const handleShowPushToken = () => {
    if (pushToken) {
      Alert.alert(
        'Expo Push Token',
        `${pushToken}\n\nYou can send a push to this device from terminal using:\nnode server/scripts/sendPushDirect.js "${pushToken}"`,
        [{ text: 'OK' }]
      );
    } else {
      Alert.alert(
        'Push Token Info',
        'Local notifications are active. On iOS simulators or Expo Go without EAS credentials, remote APNs push tokens are restricted to physical devices. Local push works immediately on all devices!'
      );
    }
  };

  const renderHeader = () => (
    <View style={styles.testCard}>
      <View style={styles.testCardHeader}>
        <View style={styles.testBadge}>
          <Ionicons name="notifications-circle" size={18} color={Colors.primary} />
          <Text style={styles.testBadgeText}>Push Notification Center</Text>
        </View>
        <TouchableOpacity
          onPress={handleShowPushToken}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          style={styles.tokenPill}
        >
          <Ionicons name="key-outline" size={13} color={Colors.primary} />
          <Text style={styles.tokenPillText}>{pushToken ? 'View Token' : 'Token Info'}</Text>
        </TouchableOpacity>
      </View>

      <Text style={styles.testDescription}>
        Test lock screen alerts, banners, and deep linking right now on this device:
      </Text>

      <View style={styles.buttonRow}>
        <TouchableOpacity
          style={[styles.testButton, styles.primaryTestButton]}
          onPress={handleTestLockScreenPush}
          activeOpacity={0.8}
        >
          <Ionicons name="lock-closed-outline" size={16} color="#FFFFFF" />
          <Text style={styles.primaryButtonText}>
            {countdown !== null ? `Triggering in ${countdown}s...` : 'Test Push (3s Lock Screen)'}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.testButton, styles.secondaryTestButton]}
          onPress={handleInstantForegroundPush}
          activeOpacity={0.8}
        >
          <Ionicons name="flash-outline" size={16} color={Colors.primary} />
          <Text style={styles.secondaryButtonText}>Instant Foreground</Text>
        </TouchableOpacity>
      </View>
    </View>
  );

  const renderItem = ({ item }: { item: NotificationItem }) => (
    <NotificationRow item={item} onPress={handleNotificationPress} />
  );

  const renderSeparator = () => <View style={styles.separator} />;

  return (
    <View style={styles.container}>
      <StatusBar style="dark" />
      <SafeAreaView edges={['top']} style={styles.safeArea}>
        {/* Header */}
        <NotificationsHeader
          onBack={handleBack}
          onMarkAllRead={handleMarkAllAsRead}
          unreadCount={unreadCount}
        />

        {/* List */}
        <FlatList
          data={notifications}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
          ListHeaderComponent={renderHeader}
          ItemSeparatorComponent={renderSeparator}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={isRefreshing}
              onRefresh={refreshNotifications}
              tintColor={Colors.primary}
              colors={[Colors.primary]}
            />
          }
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <Text style={styles.emptyTitle}>No notifications yet</Text>
              <Text style={styles.emptySubtitle}>
                You will be notified here when other swappers propose trades or interact with your wardrobe.
              </Text>
            </View>
          }
        />
      </SafeAreaView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  safeArea: {
    flex: 1,
  },
  listContent: {
    paddingBottom: 110, // Full clearance above global bottom tab bar
  },
  testCard: {
    marginHorizontal: Spacing.lg,
    marginTop: Spacing.sm,
    marginBottom: Spacing.md,
    backgroundColor: '#F8F9F8',
    borderRadius: 14,
    padding: Spacing.md,
    borderWidth: 1,
    borderColor: '#E6EAE8',
  },
  testCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  testBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  testBadgeText: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.primary,
    letterSpacing: 0.2,
  },
  tokenPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#EAF0ED',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 12,
  },
  tokenPillText: {
    fontSize: 11,
    fontWeight: '600',
    color: Colors.primary,
  },
  testDescription: {
    fontSize: 12,
    color: Colors.textSecondary,
    marginBottom: 12,
    lineHeight: 16,
  },
  buttonRow: {
    flexDirection: 'row',
    gap: 10,
  },
  testButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    borderRadius: 10,
    gap: 6,
  },
  primaryTestButton: {
    backgroundColor: Colors.primary,
  },
  primaryButtonText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  secondaryTestButton: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#D4DDD8',
  },
  secondaryButtonText: {
    color: Colors.primary,
    fontSize: 12,
    fontWeight: '600',
  },
  separator: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: Colors.borderLight,
    marginLeft: Spacing.xl + 44 + Spacing.md,
    marginRight: Spacing.xl,
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 80,
    paddingHorizontal: Spacing.xl,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: Colors.text,
    marginBottom: 4,
  },
  emptySubtitle: {
    fontSize: 13,
    color: Colors.textSecondary,
    textAlign: 'center',
    lineHeight: 18,
  },
});
