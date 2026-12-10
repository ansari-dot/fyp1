import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '@/theme/colors';
import { Typography } from '@/theme/typography';
import { Radius } from '@/theme/radius';
import { Spacing } from '@/theme/spacing';
import { ItemDetailModel } from '../types/item-detail.types';

interface ItemInfoSectionProps {
  item: ItemDetailModel;
}

export const ItemInfoSection: React.FC<ItemInfoSectionProps> = ({ item }) => {
  return (
    <View style={styles.container}>
      {/* Title */}
      <Text style={styles.title}>{item.title}</Text>

      {/* Swaps Count */}
      <View style={styles.swapsRow}>
        <Ionicons name="repeat" size={17} color="#2D4A3E" style={styles.swapIcon} />
        <Text style={styles.swapsText}>{item.swapsCount} swaps</Text>
      </View>

      {/* Pill Badges Row */}
      <View style={styles.badgesRow}>
        <View style={styles.badge}>
          <Text style={styles.badgeText}>{item.size}</Text>
        </View>
        <View style={styles.badge}>
          <Text style={styles.badgeText}>{item.condition}</Text>
        </View>
        {item.color && (
          <View style={styles.badge}>
            <Text style={styles.badgeText}>{item.color}</Text>
          </View>
        )}
        {item.brand && item.brand !== item.title.split(' ')[0] && (
          <View style={styles.badge}>
            <Text style={styles.badgeText}>{item.brand}</Text>
          </View>
        )}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    marginTop: Spacing.md,
  },
  title: {
    fontFamily: Typography.fontFamily.brand,
    fontSize: Typography.fontSize.xxl,
    fontWeight: Typography.fontWeight.bold,
    color: Colors.text,
    letterSpacing: -0.3,
  },
  swapsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 8,
  },
  swapIcon: {
    marginRight: 2,
  },
  swapsText: {
    fontFamily: Typography.fontFamily.sans,
    fontSize: Typography.fontSize.sm,
    fontWeight: '600',
    color: Colors.text,
  },
  badgesRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 14,
  },
  badge: {
    backgroundColor: '#F0ECE4', // Soft warm neutral grey pill
    paddingHorizontal: 16,
    paddingVertical: 7,
    borderRadius: Radius.full,
  },
  badgeText: {
    fontFamily: Typography.fontFamily.sans,
    fontSize: Typography.fontSize.sm,
    fontWeight: '500',
    color: Colors.text,
  },
});
