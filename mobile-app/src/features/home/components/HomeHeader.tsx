import React from 'react';
import {
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Radius, Spacing, Typography } from '@/theme';
import { NotificationBadge } from '@/components/NotificationBadge';
import { useUnreadCountsStore } from '@/services/notifications/unreadCounts.store';
import { UserProfile } from '../types';

interface HomeHeaderProps {
  user: UserProfile;
  unreadCount?: number;
  onNotificationPress?: () => void;
  onProfilePress?: () => void;
}

export const HomeHeader: React.FC<HomeHeaderProps> = ({
  user,
  unreadCount,
  onNotificationPress,
  onProfilePress,
}) => {
  const storeUnreadNotifications = useUnreadCountsStore((s) => s.unreadNotifications);
  const badgeCount = typeof unreadCount === 'number' ? unreadCount : storeUnreadNotifications;

  return (
    <View style={styles.container}>
      {/* Top brand & actions row */}
      <View style={styles.topRow}>
        <Text style={styles.brandTitle}>ReWearX</Text>

        <View style={styles.actionsRow}>
          {/* Notification Bell */}
          <Pressable
            onPress={onNotificationPress}
            style={({ pressed }) => [
              styles.iconButton,
              pressed && styles.pressed,
            ]}
            hitSlop={8}
            accessibilityLabel="Notifications">
            <Ionicons
              name="notifications-outline"
              size={24}
              color={Colors.text}
            />
            <NotificationBadge count={badgeCount} style={{ top: 2, right: 2 }} />
          </Pressable>

          {/* User Profile Avatar */}
          <Pressable
            onPress={onProfilePress}
            style={({ pressed }) => [
              styles.avatarButton,
              pressed && styles.pressed,
            ]}
            accessibilityLabel="Profile">
            <Image source={user.avatar} style={styles.avatarImage} />
          </Pressable>
        </View>
      </View>

      {/* Greeting row */}
      <View style={styles.greetingSection}>
        <Text style={styles.greetingText}>{user.greeting}</Text>
        <Text style={styles.userNameText}>
          {user.name} <Text style={styles.waveEmoji}>👋</Text>
        </Text>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.sm,
    paddingBottom: Spacing.md,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  brandTitle: {
    fontFamily: Typography.fontFamily.brand,
    fontSize: Typography.fontSize.xxl,
    fontWeight: '700',
    color: Colors.text,
    letterSpacing: -0.5,
  },
  actionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  iconButton: {
    position: 'relative',
    padding: Spacing.xs,
  },
  notificationDot: {
    position: 'absolute',
    top: 3,
    right: 3,
    width: 8,
    height: 8,
    borderRadius: Radius.full,
    backgroundColor: Colors.notificationDot,
    borderWidth: 1.5,
    borderColor: Colors.background,
  },
  avatarButton: {
    padding: 2,
    borderRadius: Radius.full,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  avatarImage: {
    width: 36,
    height: 36,
    borderRadius: 18,
  },
  greetingSection: {
    marginTop: Spacing.md,
  },
  greetingText: {
    fontSize: Typography.fontSize.sm,
    color: Colors.textSecondary,
    fontWeight: '400',
    marginBottom: 2,
  },
  userNameText: {
    fontSize: Typography.fontSize.xl,
    fontWeight: '700',
    color: Colors.text,
    letterSpacing: -0.3,
  },
  waveEmoji: {
    fontSize: Typography.fontSize.lg,
  },
  pressed: {
    opacity: 0.7,
  },
});
