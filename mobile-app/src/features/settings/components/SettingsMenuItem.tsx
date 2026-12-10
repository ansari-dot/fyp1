import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SettingsMenuItemConfig } from '../types/settings.types';
import { Colors } from '@/theme/colors';
import { Radius } from '@/theme/radius';
import { Typography } from '@/theme/typography';
import { Spacing } from '@/theme/spacing';

interface SettingsMenuItemProps {
  item: SettingsMenuItemConfig;
  onPress: (item: SettingsMenuItemConfig) => void;
  isLast?: boolean;
}

export const SettingsMenuItem: React.FC<SettingsMenuItemProps> = ({
  item,
  onPress,
  isLast = false,
}) => {
  const iconColor = item.isDestructive ? Colors.favorite : Colors.primary;
  const iconBg = item.isDestructive ? '#FEF2F2' : Colors.primaryLight;
  const textColor = item.isDestructive ? Colors.favorite : Colors.text;

  return (
    <View style={styles.wrapper}>
      <TouchableOpacity
        style={styles.container}
        onPress={() => onPress(item)}
        activeOpacity={0.7}
        accessibilityRole="button"
        accessibilityLabel={item.accessibilityLabel || item.title}
      >
        <View style={[styles.iconBadge, { backgroundColor: iconBg }]}>
          <Ionicons name={item.iconName} size={18} color={iconColor} />
        </View>

        <View style={styles.textCol}>
          <Text style={[styles.title, { color: textColor }]} numberOfLines={1}>
            {item.title}
          </Text>
          {!!item.subtitle && (
            <Text style={styles.subtitle} numberOfLines={1}>
              {item.subtitle}
            </Text>
          )}
        </View>

        {!!item.badgeText && (
          <View style={styles.badge}>
            <Text style={styles.badgeText}>{item.badgeText}</Text>
          </View>
        )}

        {item.showChevron !== false && (
          <Ionicons name="chevron-forward" size={17} color={Colors.textMuted} />
        )}
      </TouchableOpacity>

      {!isLast && <View style={styles.separator} />}
    </View>
  );
};

const styles = StyleSheet.create({
  wrapper: {
    backgroundColor: 'transparent',
  },
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md + 2,
    minHeight: 58,
  },
  iconBadge: {
    width: 36,
    height: 36,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: Spacing.md,
  },
  textCol: {
    flex: 1,
    marginRight: Spacing.sm,
    justifyContent: 'center',
  },
  title: {
    fontFamily: Typography.fontFamily.sans,
    fontSize: Typography.fontSize.base,
    fontWeight: Typography.fontWeight.semiBold,
  },
  subtitle: {
    fontFamily: Typography.fontFamily.sans,
    fontSize: Typography.fontSize.xs,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  badge: {
    paddingHorizontal: Spacing.sm + 2,
    paddingVertical: 3,
    borderRadius: Radius.full,
    backgroundColor: Colors.accentLight,
    marginRight: Spacing.xs,
  },
  badgeText: {
    fontSize: 11,
    fontWeight: Typography.fontWeight.bold,
    color: Colors.accent,
  },
  separator: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: Colors.borderLight,
    marginLeft: Spacing.lg + 36 + Spacing.md,
    marginRight: Spacing.lg,
  },
});
