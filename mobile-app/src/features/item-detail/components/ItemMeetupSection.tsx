import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '@/theme/colors';
import { Typography } from '@/theme/typography';
import { Spacing } from '@/theme/spacing';

interface ItemMeetupSectionProps {
  range: string;
  onPress?: () => void;
}

export const ItemMeetupSection: React.FC<ItemMeetupSectionProps> = ({
  range,
  onPress,
}) => {
  return (
    <View style={styles.container}>
      <Text style={styles.heading}>Meetup / Shipping</Text>
      <TouchableOpacity
        onPress={onPress}
        style={styles.row}
        activeOpacity={0.7}
        accessibilityRole="button"
        accessibilityLabel="Meetup and shipping details"
      >
        <View style={styles.left}>
          <Ionicons name="location-outline" size={17} color={Colors.text} />
          <Text style={styles.rangeText}>{range}</Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color={Colors.textMuted} />
      </TouchableOpacity>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    marginTop: Spacing.xl,
    paddingBottom: Spacing.sm,
  },
  heading: {
    fontFamily: Typography.fontFamily.sans,
    fontSize: Typography.fontSize.base,
    fontWeight: Typography.fontWeight.bold,
    color: Colors.text,
    marginBottom: 10,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 4,
  },
  left: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  rangeText: {
    fontFamily: Typography.fontFamily.sans,
    fontSize: Typography.fontSize.sm,
    color: Colors.text,
    fontWeight: '500',
  },
});
