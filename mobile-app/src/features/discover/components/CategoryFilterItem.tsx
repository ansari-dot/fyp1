import React from 'react';
import { StyleSheet, Text, TouchableOpacity } from 'react-native';
import { DiscoverCategory } from '../types/discover.types';
import { Colors } from '@/theme/colors';
import { Typography } from '@/theme/typography';
import { Radius } from '@/theme/radius';
import { Spacing } from '@/theme/spacing';

interface CategoryFilterItemProps {
  category: DiscoverCategory;
  isActive: boolean;
  onPress: (category: DiscoverCategory) => void;
}

export const CategoryFilterItem: React.FC<CategoryFilterItemProps> = ({
  category,
  isActive,
  onPress,
}) => {
  return (
    <TouchableOpacity
      style={[
        styles.container,
        isActive ? styles.containerActive : styles.containerInactive,
      ]}
      onPress={() => onPress(category)}
      activeOpacity={0.7}
      accessibilityRole="button"
      accessibilityState={{ selected: isActive }}
    >
      <Text
        style={[
          styles.label,
          isActive ? styles.labelActive : styles.labelInactive,
        ]}
      >
        {category}
      </Text>
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm,
    borderRadius: Radius.full,
    marginRight: Spacing.sm,
    justifyContent: 'center',
    alignItems: 'center',
  },
  containerActive: {
    backgroundColor: Colors.primary, // Deep earthy forest green #2D4A3E
    borderWidth: 1,
    borderColor: Colors.primary,
  },
  containerInactive: {
    backgroundColor: Colors.card,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  label: {
    fontSize: Typography.fontSize.sm,
    fontWeight: Typography.fontWeight.medium,
  },
  labelActive: {
    color: Colors.textLight,
    fontWeight: Typography.fontWeight.semiBold,
  },
  labelInactive: {
    color: Colors.text,
  },
});
