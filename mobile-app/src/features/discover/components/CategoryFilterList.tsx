import React from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { CategoryFilterItem } from './CategoryFilterItem';
import { DISCOVER_CATEGORIES } from '../constants/discover.constants';
import { DiscoverCategory } from '../types/discover.types';
import { Spacing } from '@/theme/spacing';

interface CategoryFilterListProps {
  activeCategory: DiscoverCategory;
  onSelectCategory: (category: DiscoverCategory) => void;
}

export const CategoryFilterList: React.FC<CategoryFilterListProps> = ({
  activeCategory,
  onSelectCategory,
}) => {
  return (
    <View style={styles.wrapper}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.container}
      >
        {DISCOVER_CATEGORIES.map((category) => (
          <CategoryFilterItem
            key={category}
            category={category}
            isActive={activeCategory === category}
            onPress={onSelectCategory}
          />
        ))}
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  wrapper: {
    marginBottom: Spacing.md,
  },
  container: {
    paddingHorizontal: Spacing.xl,
    paddingVertical: Spacing.xs,
  },
});
