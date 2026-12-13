import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';

import { Colors, Radius, Spacing, Typography } from '@/theme';
import { isValidCoordinates } from '@/services/location/locationService';
import { useLocationStore } from '@/services/location/locationStore';
import { LocationPickerModal } from '@/components/LocationPickerModal';
import { DiscoverFilterModal } from '@/features/discover/components/DiscoverFilterModal';
import { useDiscoverStore } from '@/features/discover/store/discover.store';
import { ProductCondition, SortOption } from '@/features/discover/types/discover.types';
import { CategoryList } from '../components/CategoryList';
import { HomeHeader } from '../components/HomeHeader';
import { NearbySwaps } from '../components/NearbySwaps';
import { ProductCard } from '../components/ProductCard';
import { PromotionalBanner } from '../components/PromotionalBanner';
import { RecommendedProducts } from '../components/RecommendedProducts';
import { SearchBar } from '../components/SearchBar';
import { SwappersOfTheWeek } from '../components/SwappersOfTheWeek';
import { useHomeData } from '../hooks/useHomeData';
import { Category, NearbySwapItem, Product, SwapperOfWeekItem } from '../types';

export const HomeScreen: React.FC = () => {
  const router = useRouter();
  const radiusKm = useLocationStore((s) => s.radiusKm);
  const latitude = useLocationStore((s) => s.latitude);
  const longitude = useLocationStore((s) => s.longitude);
  const setSavedRadiusKm = useLocationStore((s) => s.setRadiusKm);
  const useCurrentGpsLocation = useLocationStore((s) => s.useCurrentGpsLocation);
  const isLocationHydrated = useLocationStore((s) => s.isHydrated);
  const hasLocation = isValidCoordinates(latitude, longitude);

  const sortBy = useDiscoverStore((s) => s.sortBy);
  const conditionFilter = useDiscoverStore((s) => s.conditionFilter);
  const maxDistanceKm = useDiscoverStore((s) => s.maxDistanceKm);
  const setSortBy = useDiscoverStore((s) => s.setSortBy);
  const setConditionFilter = useDiscoverStore((s) => s.setConditionFilter);
  const setMaxDistanceKm = useDiscoverStore((s) => s.setMaxDistanceKm);
  const setDiscoverQuery = useDiscoverStore((s) => s.setSearchQuery);
  const setDiscoverCategoryId = useDiscoverStore((s) => s.setSelectedCategoryId);
  const resetDiscoverFilters = useDiscoverStore((s) => s.resetFilters);

  const [isFilterModalOpen, setIsFilterModalOpen] = useState(false);
  const [isLocationModalOpen, setIsLocationModalOpen] = useState(false);
  const hasPromptedLocationRef = useRef(false);

  useEffect(() => {
    if (!isLocationHydrated || hasPromptedLocationRef.current) return;
    hasPromptedLocationRef.current = true;
    void useCurrentGpsLocation();
  }, [isLocationHydrated, useCurrentGpsLocation]);

  const activeFilterCount =
    (sortBy !== 'recent' ? 1 : 0) +
    (conditionFilter !== null ? 1 : 0) +
    (maxDistanceKm !== null ? 1 : 0);

  const {
    user,
    categories,
    selectedCategoryId,
    selectCategory,
    searchQuery,
    setSearchQuery,
    quickSearchResults,
    isSearching,
    banners,
    recommendedProducts,
    toggleRecommendedFavorite,
    nearbySwaps,
    toggleNearbyFavorite,
    swappersOfWeek,
    isLoading,
    isRefreshing,
    error,
    refreshHome,
  } = useHomeData();

  const handleNotificationPress = () => {
    router.push('/notifications');
  };

  const handleProfilePress = () => {
    router.push('/profile');
  };

  const handleSearchSubmit = () => {
    const trimmed = searchQuery.trim();
    if (trimmed) {
      setDiscoverQuery(trimmed);
      if (selectedCategoryId) {
        setDiscoverCategoryId(Number(selectedCategoryId));
      }
      router.push({
        pathname: '/browse',
        params: {
          query: trimmed,
          ...(selectedCategoryId ? { categoryId: selectedCategoryId } : {}),
        },
      });
    }
  };

  const handleFilterPress = () => {
    setIsFilterModalOpen(true);
  };

  const handleApplyHomeFilters = (filters: {
    sortBy: SortOption;
    condition: ProductCondition | null;
    maxDistanceKm: number | null;
  }) => {
    setSortBy(filters.sortBy);
    setConditionFilter(filters.condition);
    setMaxDistanceKm(filters.maxDistanceKm);
    if (typeof filters.maxDistanceKm === 'number') {
      void setSavedRadiusKm(filters.maxDistanceKm, true);
    }
    const trimmed = searchQuery.trim();
    setDiscoverQuery(trimmed);
    setDiscoverCategoryId(selectedCategoryId ? Number(selectedCategoryId) : null);
    router.push({
      pathname: '/browse',
      params: {
        ...(trimmed ? { query: trimmed } : {}),
        ...(selectedCategoryId ? { categoryId: selectedCategoryId } : {}),
        sortBy: filters.sortBy,
        ...(filters.maxDistanceKm ? { radius: String(filters.maxDistanceKm) } : {}),
      },
    });
  };

  const handleCategoryPress = (category: Category) => {
    if (category.id === 'all') {
      setDiscoverCategoryId(null);
      router.push('/browse');
      return;
    }
    setDiscoverCategoryId(Number(category.id));
    router.push({
      pathname: '/browse',
      params: { categoryId: category.id },
    });
  };

  const handleBannerCTA = () => {
    router.push('/swaps');
  };

  const handleProductPress = (product: Product) => {
    router.push({ pathname: '/item-detail', params: { id: product.id } });
  };

  const handleNearbyItemPress = (item: NearbySwapItem) => {
    router.push({ pathname: '/item-detail', params: { id: item.id } });
  };

  const handleSwapperPress = (swapper: SwapperOfWeekItem) => {
    router.push({ pathname: '/user-profile', params: { id: swapper.id } });
  };

  const handleSeeAllRecommended = () => {
    if (selectedCategoryId) {
      router.push({ pathname: '/browse', params: { categoryId: selectedCategoryId } });
    } else {
      router.push('/browse');
    }
  };

  const handleSeeAllNearby = () => {
    router.push('/nearby');
  };

  const handleAddSwap = () => {
    router.push('/swaps');
  };

  return (
    <View style={styles.container}>
      <StatusBar style="dark" />
      <SafeAreaView style={styles.safeArea} edges={['top']}>
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.scrollContent}
          refreshControl={
            <RefreshControl
              refreshing={isRefreshing}
              onRefresh={refreshHome}
              tintColor={Colors.primary}
              colors={[Colors.primary]}
            />
          }>
          {/* 1. Header with ReWearX branding and user greeting */}
          <HomeHeader
            user={user}
            onNotificationPress={handleNotificationPress}
            onProfilePress={handleProfilePress}
          />

          {error && (
            <TouchableOpacity style={styles.errorBanner} onPress={refreshHome} activeOpacity={0.8}>
              <Text style={styles.errorBannerText}>{error} Tap to retry.</Text>
            </TouchableOpacity>
          )}

          {isLoading && recommendedProducts.length === 0 ? (
            <View style={styles.loadingWrap}>
              <ActivityIndicator size="large" color={Colors.primary} />
            </View>
          ) : null}

          {/* 2. Full-width rounded Search Bar */}
          <SearchBar
            value={searchQuery}
            onChangeText={setSearchQuery}
            onSubmit={handleSearchSubmit}
            onFilterPress={handleFilterPress}
            activeFilterCount={activeFilterCount}
          />

          {searchQuery.trim().length >= 2 && (
            <View style={styles.liveSearchCard}>
              {isSearching ? (
                <View style={styles.liveSearchLoading}>
                  <ActivityIndicator size="small" color={Colors.primary} />
                  <Text style={styles.liveSearchMuted}>Searching items...</Text>
                </View>
              ) : quickSearchResults.length === 0 ? (
                <Text style={styles.liveSearchEmpty}>
                  No items found for &ldquo;{searchQuery.trim()}&rdquo;.
                </Text>
              ) : (
                <>
                  {quickSearchResults.map((item) => (
                    <TouchableOpacity
                      key={item.id}
                      style={styles.liveSearchRow}
                      onPress={() =>
                        router.push({ pathname: '/item-detail', params: { id: item.id } })
                      }
                      activeOpacity={0.75}
                    >
                      <Image source={item.image} style={styles.liveSearchThumb} resizeMode="cover" />
                      <View style={styles.liveSearchInfo}>
                        <Text style={styles.liveSearchTitle} numberOfLines={1}>
                          {item.title}
                        </Text>
                        <Text style={styles.liveSearchMeta} numberOfLines={1}>
                          {item.condition} • Size {item.size}
                          {item.distanceLabel ? ` • ${item.distanceLabel}` : ''}
                        </Text>
                      </View>
                      <Ionicons name="chevron-forward" size={16} color={Colors.textMuted} />
                    </TouchableOpacity>
                  ))}
                  <TouchableOpacity
                    style={styles.liveSearchFooter}
                    onPress={handleSearchSubmit}
                    activeOpacity={0.8}
                  >
                    <Text style={styles.liveSearchFooterText}>
                      See all results in Browse
                    </Text>
                    <Ionicons name="arrow-forward" size={14} color={Colors.primary} />
                  </TouchableOpacity>
                </>
              )}
            </View>
          )}

          {/* 3. Horizontally Scrollable Categories */}
          <CategoryList
            categories={categories}
            selectedCategoryId={selectedCategoryId}
            onSelectCategory={handleCategoryPress}
          />

          {/* 4. Promotional Banner Slider */}
          <PromotionalBanner
            banners={banners}
            onPressCTA={handleBannerCTA}
          />

          {/* 5. Recommended For You Horizontal Collection */}
          <RecommendedProducts
            products={recommendedProducts}
            onProductPress={handleProductPress}
            onFavoritePress={toggleRecommendedFavorite}
            onSeeAllPress={handleSeeAllRecommended}
            onEditPreferencesPress={() => router.push('/recommendation-settings')}
          />

          {/* 6. Nearby Swaps Collection with Floating Action Button */}
          <NearbySwaps
            items={nearbySwaps}
            radiusKm={radiusKm}
            hasLocation={hasLocation}
            onItemPress={handleNearbyItemPress}
            onFavoritePress={toggleNearbyFavorite}
            onSeeAllPress={handleSeeAllNearby}
            onAddPress={handleAddSwap}
            onSetLocationPress={() => setIsLocationModalOpen(true)}
          />

          {/* 7. Swappers of the Week */}
          <SwappersOfTheWeek
            items={swappersOfWeek}
            isLoading={isLoading}
            onSwapperPress={handleSwapperPress}
          />
        </ScrollView>

        <DiscoverFilterModal
          visible={isFilterModalOpen}
          onClose={() => setIsFilterModalOpen(false)}
          currentSortBy={sortBy}
          currentCondition={conditionFilter}
          currentMaxDistance={maxDistanceKm}
          onApply={handleApplyHomeFilters}
          onReset={resetDiscoverFilters}
        />

        <LocationPickerModal
          visible={isLocationModalOpen}
          onClose={() => setIsLocationModalOpen(false)}
        />
      </SafeAreaView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  safeArea: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: 96, // Ample clearance for the bottom navigation bar
  },
  errorBanner: {
    marginHorizontal: 20,
    marginBottom: 10,
    padding: 10,
    borderRadius: 10,
    backgroundColor: '#FEF2F2',
  },
  errorBannerText: {
    color: '#B91C1C',
    fontSize: 13,
    textAlign: 'center',
  },
  loadingWrap: {
    paddingVertical: 24,
    alignItems: 'center',
  },
  liveSearchCard: {
    marginHorizontal: Spacing.xl,
    marginTop: -Spacing.sm,
    marginBottom: Spacing.lg,
    backgroundColor: Colors.card,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Colors.border,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 4,
  },
  liveSearchLoading: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
    padding: Spacing.md,
  },
  liveSearchMuted: {
    fontSize: Typography.fontSize.xs,
    color: Colors.textSecondary,
  },
  liveSearchEmpty: {
    fontSize: Typography.fontSize.xs,
    color: Colors.textSecondary,
    textAlign: 'center',
    padding: Spacing.md,
  },
  liveSearchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm + 2,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Colors.borderLight,
  },
  liveSearchThumb: {
    width: 40,
    height: 40,
    borderRadius: Radius.md,
    backgroundColor: Colors.cardSubtle,
  },
  liveSearchInfo: {
    flex: 1,
  },
  liveSearchTitle: {
    fontSize: Typography.fontSize.sm,
    fontWeight: Typography.fontWeight.semiBold,
    color: Colors.text,
  },
  liveSearchMeta: {
    fontSize: Typography.fontSize.xs,
    color: Colors.textSecondary,
    marginTop: 1,
  },
  liveSearchFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: Spacing.sm + 2,
    backgroundColor: Colors.cardSubtle,
  },
  liveSearchFooterText: {
    fontSize: Typography.fontSize.xs,
    fontWeight: Typography.fontWeight.bold,
    color: Colors.primary,
  },
});
