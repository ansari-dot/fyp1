import React from 'react';
import {
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { Spacing } from '@/theme';
import { Category } from '../types';
import { CategoryItem } from './CategoryItem';

interface CategoryListProps {
  categories: Category[];
  selectedCategoryId?: string;
  onSelectCategory?: (category: Category) => void;
}

const ALL_CATEGORY: Category = {
  id: 'all',
  name: 'All',
  icon: 'apps-outline',
};

export const CategoryList: React.FC<CategoryListProps> = ({
  categories,
  selectedCategoryId,
  onSelectCategory,
}) => {
  const items = [ALL_CATEGORY, ...categories];
  const activeId = selectedCategoryId || 'all';

  return (
    <View style={styles.wrapper}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.container}>
        {items.map((category) => (
          <CategoryItem
            key={category.id}
            category={category}
            isSelected={category.id === activeId}
            onPress={onSelectCategory}
          />
        ))}
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  wrapper: {
    marginBottom: Spacing.xl,
  },
  container: {
    paddingHorizontal: Spacing.xl,
    gap: Spacing.md,
    flexDirection: 'row',
    justifyContent: 'space-between',
    minWidth: '100%',
  },
});
