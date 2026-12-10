import React from 'react';
import {
  FlatList,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Radius, Spacing } from '@/theme';
import { Product } from '../types';
import { ProductCard } from './ProductCard';
import { SectionHeader } from './SectionHeader';

interface RecommendedProductsProps {
  products: Product[];
  onProductPress?: (product: Product) => void;
  onFavoritePress?: (product: Product) => void;
  onSeeAllPress?: () => void;
  onEditPreferencesPress?: () => void;
}

export const RecommendedProducts: React.FC<RecommendedProductsProps> = ({
  products,
  onProductPress,
  onFavoritePress,
  onSeeAllPress,
  onEditPreferencesPress,
}) => {
  return (
    <View style={styles.container}>
      <SectionHeader
        title="Recommended for you"
        actionText="See all →"
        onActionPress={onSeeAllPress}
      />

      {products.length === 0 ? (
        <TouchableOpacity
          style={styles.emptyCard}
          onPress={onEditPreferencesPress}
          activeOpacity={0.8}
        >
          <Ionicons name="sparkles-outline" size={20} color={Colors.primary} />
          <Text style={styles.emptyText}>
            No items match your selected interests yet. Tap to update your preferences.
          </Text>
        </TouchableOpacity>
      ) : (
        <FlatList
          data={products}
          horizontal
          showsHorizontalScrollIndicator={false}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          ItemSeparatorComponent={() => <View style={styles.separator} />}
          renderItem={({ item }) => (
            <ProductCard
              product={item}
              onPress={onProductPress}
              onFavoritePress={onFavoritePress}
            />
          )}
        />
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    marginBottom: Spacing.xxl,
  },
  listContent: {
    paddingHorizontal: Spacing.xl,
  },
  separator: {
    width: Spacing.md,
  },
  emptyCard: {
    marginHorizontal: Spacing.xl,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    borderRadius: Radius.lg,
    backgroundColor: Colors.cardSubtle,
    borderWidth: 1,
    borderColor: Colors.border,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  emptyText: {
    flex: 1,
    fontSize: 13,
    color: Colors.textSecondary,
  },
});
