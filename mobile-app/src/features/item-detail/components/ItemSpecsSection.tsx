import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Colors } from '@/theme/colors';
import { Radius } from '@/theme/radius';
import { Spacing } from '@/theme/spacing';
import { Typography } from '@/theme/typography';
import { ItemDetailModel } from '../types/item-detail.types';

interface ItemSpecsSectionProps {
  item: ItemDetailModel;
}

function formatAttrValue(val?: string | null): string {
  if (!val) return '-';
  return val
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

export const ItemSpecsSection: React.FC<ItemSpecsSectionProps> = ({ item }) => {
  const specs = [
    { label: 'Category', value: item.category },
    { label: 'Type', value: formatAttrValue(item.productType) },
    { label: 'Department', value: formatAttrValue(item.department) },
    { label: 'Gender', value: item.gender },
    { label: 'Color', value: formatAttrValue(item.color) },
    { label: 'Brand', value: item.brand || 'Unbranded' },
    { label: 'Style', value: formatAttrValue(item.style) },
    { label: 'Fit', value: formatAttrValue(item.fit) },
    { label: 'Neckline', value: formatAttrValue(item.neckline) },
    { label: 'Length', value: formatAttrValue(item.length) },
    { label: 'Pieces', value: formatAttrValue(item.pieceCount) },
    { label: 'Occasion', value: formatAttrValue(item.occasion) },
    { label: 'Season', value: formatAttrValue(item.season) },
    { label: 'Pattern', value: formatAttrValue(item.pattern) },
    { label: 'Sleeve', value: formatAttrValue(item.sleeveLength) },
  ].filter((entry) => entry.value && entry.value !== '-');

  if (specs.length === 0) return null;

  return (
    <View style={styles.container}>
      <Text style={styles.heading}>Garment Details</Text>
      <View style={styles.grid}>
        {specs.map((spec) => (
          <View key={spec.label} style={styles.specCard}>
            <Text style={styles.specLabel}>{spec.label}</Text>
            <Text style={styles.specValue} numberOfLines={1}>
              {spec.value}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    marginTop: Spacing.lg,
  },
  heading: {
    fontFamily: Typography.fontFamily.sans,
    fontSize: Typography.fontSize.base,
    fontWeight: Typography.fontWeight.bold,
    color: Colors.text,
    marginBottom: Spacing.sm,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
  },
  specCard: {
    width: '48.5%',
    backgroundColor: '#F6F3EC',
    borderRadius: Radius.lg,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm + 2,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: Colors.borderLight,
  },
  specLabel: {
    fontFamily: Typography.fontFamily.sans,
    fontSize: Typography.fontSize.xs,
    color: Colors.textMuted,
    marginBottom: 2,
  },
  specValue: {
    fontFamily: Typography.fontFamily.sans,
    fontSize: Typography.fontSize.sm,
    fontWeight: Typography.fontWeight.semiBold,
    color: Colors.text,
  },
});
