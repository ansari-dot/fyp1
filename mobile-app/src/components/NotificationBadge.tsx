import React from 'react';
import { StyleSheet, Text, View, ViewStyle } from 'react-native';

interface NotificationBadgeProps {
  count: number;
  style?: ViewStyle;
}

export const NotificationBadge: React.FC<NotificationBadgeProps> = ({ count, style }) => {
  if (!count || count <= 0) return null;

  const label = count > 9 ? '9+' : String(count);

  return (
    <View style={[styles.badge, label.length > 1 && styles.badgeWide, style]} pointerEvents="none">
      <Text style={styles.text} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
};

const styles = StyleSheet.create({
  badge: {
    position: 'absolute',
    top: -4,
    right: -6,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: '#EF4444',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
    zIndex: 10,
  },
  badgeWide: {
    minWidth: 22,
    paddingHorizontal: 5,
  },
  text: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '700',
    lineHeight: 12,
    textAlign: 'center',
  },
});
