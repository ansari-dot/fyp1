import React from 'react';
import {
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { ExpandableText } from '@/components/ExpandableText';
import { NotificationItem } from '../types/notifications.types';
import { Colors } from '@/theme/colors';
import { Typography } from '@/theme/typography';
import { Radius } from '@/theme/radius';
import { Spacing } from '@/theme/spacing';

interface NotificationRowProps {
  item: NotificationItem;
  onPress: (item: NotificationItem) => void;
}

export const NotificationRow: React.FC<NotificationRowProps> = ({ item, onPress }) => {
  const getIcon = () => {
    switch (item.type) {
      case 'swap_request':
        return { name: 'repeat' as const, color: Colors.primary, bg: '#E8EFE9' };
      case 'swap_accepted':
        return { name: 'checkmark-circle' as const, color: '#2E7D32', bg: '#E8F5E9' };
      case 'swap_rejected':
        return { name: 'close-circle' as const, color: Colors.favorite, bg: '#FFEBEE' };
      case 'listing_update':
        return { name: 'eye-outline' as const, color: '#B88232', bg: '#FDF6E9' };
      case 'account':
      default:
        return { name: 'shield-checkmark-outline' as const, color: Colors.primary, bg: '#E8EFE9' };
    }
  };

  const iconInfo = getIcon();

  return (
    <Pressable
      style={({ pressed }) => [
        styles.container,
        !item.isRead && styles.unreadContainer,
        pressed && styles.pressed,
      ]}
      onPress={() => onPress(item)}
      accessibilityRole="button"
    >
      {/* Icon / Avatar */}
      <View style={styles.iconWrapper}>
        {item.avatar ? (
          <Image source={item.avatar} style={styles.avatar} resizeMode="cover" />
        ) : (
          <View style={[styles.iconCircle, { backgroundColor: iconInfo.bg }]}>
            <Ionicons name={iconInfo.name} size={18} color={iconInfo.color} />
          </View>
        )}
        {!item.isRead && <View style={styles.unreadDot} />}
      </View>

      {/* Message Info */}
      <View style={styles.content}>
        <View style={styles.titleRow}>
          <Text style={[styles.title, !item.isRead && styles.unreadText]} numberOfLines={1}>
            {item.title}
          </Text>
          <Text style={styles.timeText}>{item.timeAgo}</Text>
        </View>

        <ExpandableText
          text={item.message}
          previewLines={2}
          collapseThresholdChars={95}
          style={styles.message}
        />
      </View>
    </Pressable>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingHorizontal: Spacing.xl,
    paddingVertical: Spacing.md,
    backgroundColor: 'transparent',
  },
  unreadContainer: {
    backgroundColor: 'rgba(45, 74, 62, 0.03)',
  },
  pressed: {
    backgroundColor: 'rgba(0, 0, 0, 0.04)',
  },
  iconWrapper: {
    position: 'relative',
    marginRight: Spacing.md,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: Colors.cardSubtle,
  },
  iconCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  unreadDot: {
    position: 'absolute',
    top: 0,
    right: 0,
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: Colors.primary,
    borderWidth: 2,
    borderColor: Colors.background,
  },
  content: {
    flex: 1,
    justifyContent: 'center',
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 2,
  },
  title: {
    fontFamily: Typography.fontFamily.sans,
    fontSize: Typography.fontSize.sm + 1,
    fontWeight: Typography.fontWeight.semiBold,
    color: Colors.text,
    flex: 1,
    marginRight: Spacing.sm,
  },
  unreadText: {
    fontWeight: Typography.fontWeight.bold,
    color: Colors.text,
  },
  timeText: {
    fontSize: Typography.fontSize.xs,
    color: Colors.textMuted,
  },
  message: {
    fontFamily: Typography.fontFamily.sans,
    fontSize: Typography.fontSize.xs + 1,
    color: Colors.textSecondary,
    lineHeight: 18,
  },
});
