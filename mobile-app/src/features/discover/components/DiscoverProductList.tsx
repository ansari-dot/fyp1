import React from 'react';
import {
  ActivityIndicator,
  FlatList,
  RefreshControl,
  StyleSheet,
  View,
} from 'react-native';
import { DiscoverProduct } from '../types/discover.types';
import { DiscoverProductCard } from './DiscoverProductCard';
import { EmptyDiscoverState } from './EmptyDiscoverState';
import { Colors } from '@/theme/colors';

interface DiscoverProductListProps {
  products: DiscoverProduct[];
  isRefreshing: boolean;
  isLoadingMore?: boolean;
  onRefresh: () => void;
  onLoadMore?: () => void;
  onToggleFavorite: (id: string) => void;
  onSelectProduct?: (product: DiscoverProduct) => void;
  onResetFilters: () => void;
  activeRadiusKm?: number | null;
  onIncreaseRadius?: (nextRadiusKm: number) => void;
  onChangeLocation?: () => void;
  ListHeaderComponent?: React.ReactElement;
}

export const DiscoverProductList: React.FC<DiscoverProductListProps> = ({
  products,
  isRefreshing,
  isLoadingMore = false,
  onRefresh,
  onLoadMore,
  onToggleFavorite,
  onSelectProduct,
  onResetFilters,
  activeRadiusKm,
  onIncreaseRadius,
  onChangeLocation,
  ListHeaderComponent,
}) => {
  const renderItem = ({ item }: { item: DiscoverProduct }) => (
    <DiscoverProductCard
      product={item}
      onToggleFavorite={onToggleFavorite}
      onPress={onSelectProduct}
    />
  );

  const renderSeparator = () => <View style={styles.separator} />;

  return (
    <FlatList
      data={products}
      keyExtractor={(item) => item.id}
      renderItem={renderItem}
      ItemSeparatorComponent={renderSeparator}
      ListHeaderComponent={ListHeaderComponent ?? undefined}
      ListEmptyComponent={
        <EmptyDiscoverState
          onResetFilters={onResetFilters}
          activeRadiusKm={activeRadiusKm}
          onIncreaseRadius={onIncreaseRadius}
          onChangeLocation={onChangeLocation}
        />
      }
      ListFooterComponent={
        isLoadingMore ? (
          <View style={styles.footerLoader}>
            <ActivityIndicator size="small" color={Colors.primary} />
          </View>
        ) : undefined
      }
      contentContainerStyle={styles.listContent}
      showsVerticalScrollIndicator={false}
      onEndReached={onLoadMore}
      onEndReachedThreshold={0.4}
      refreshControl={
        <RefreshControl
          refreshing={isRefreshing}
          onRefresh={onRefresh}
          tintColor={Colors.primary}
          colors={[Colors.primary]}
        />
      }
    />
  );
};

const styles = StyleSheet.create({
  listContent: {
    paddingBottom: 110,
  },
  separator: {
    height: 1,
    backgroundColor: Colors.borderLight,
    marginHorizontal: 20,
  },
  footerLoader: {
    paddingVertical: 16,
    alignItems: 'center',
  },
});
