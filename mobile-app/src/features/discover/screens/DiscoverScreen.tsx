import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Linking, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { LocationPickerModal } from '@/components/LocationPickerModal';
import { isValidCoordinates } from '@/services/location/locationService';
import { useLocationStore } from '@/services/location/locationStore';
import { DiscoverHeader } from '../components/DiscoverHeader';
import { CategoryFilterList } from '../components/CategoryFilterList';
import { DiscoverProductList } from '../components/DiscoverProductList';
import { DiscoverFilterModal } from '../components/DiscoverFilterModal';
import { useDiscoverProducts } from '../hooks/useDiscoverProducts';
import { useDiscoverFilters } from '../hooks/useDiscoverFilters';
import { useDiscoverStore } from '../store/discover.store';
import { Colors } from '@/theme/colors';
import { Radius } from '@/theme/radius';
import { Spacing } from '@/theme/spacing';
import { Typography } from '@/theme/typography';
import { SortOption } from '../types/discover.types';

export const DiscoverScreen: React.FC = () => {
  const router = useRouter();
  const params = useLocalSearchParams<{
    query?: string;
    categoryId?: string;
    sortBy?: string;
    radius?: string;
  }>();
  const setSearchQuery = useDiscoverStore((s) => s.setSearchQuery);
  const setSelectedCategoryId = useDiscoverStore((s) => s.setSelectedCategoryId);

  const locationName = useLocationStore((s) => s.locationName);
  const latitude = useLocationStore((s) => s.latitude);
  const longitude = useLocationStore((s) => s.longitude);
  const locationSource = useLocationStore((s) => s.locationSource);
  const savedRadiusKm = useLocationStore((s) => s.radiusKm);
  const gpsStatus = useLocationStore((s) => s.gpsStatus);
  const isLocating = useLocationStore((s) => s.isLocating);
  const useCurrentGpsLocation = useLocationStore((s) => s.useCurrentGpsLocation);
  const setSavedRadiusKm = useLocationStore((s) => s.setRadiusKm);

  const [isLocationModalOpen, setIsLocationModalOpen] = useState(false);
  const [showRadiusInModal, setShowRadiusInModal] = useState(false);
  const lastParamsKeyRef = useRef<string>('');
  const prevSavedRadiusRef = useRef<number>(savedRadiusKm);

  const {
    activeCategory,
    setActiveCategory,
    sortBy,
    setSortBy,
    conditionFilter,
    setConditionFilter,
    maxDistanceKm,
    setMaxDistanceKm,
    isFilterModalOpen,
    openFilterModal,
    closeFilterModal,
    resetFilters,
    activeFilterCount,
  } = useDiscoverFilters();

  useEffect(() => {
    const paramKey = `${params.query ?? ''}|${params.categoryId ?? ''}|${params.sortBy ?? ''}|${params.radius ?? ''}`;
    if (lastParamsKeyRef.current === paramKey) return;
    lastParamsKeyRef.current = paramKey;

    if (typeof params.query === 'string') {
      setSearchQuery(params.query);
    }
    if (typeof params.categoryId === 'string' && !Number.isNaN(Number(params.categoryId))) {
      setSelectedCategoryId(Number(params.categoryId));
    }
    if (params.sortBy === 'recent' || params.sortBy === 'nearest' || params.sortBy === 'most_swapped') {
      setSortBy(params.sortBy as SortOption);
      if (params.sortBy === 'nearest') {
        const paramRadius = params.radius ? Number(params.radius) : NaN;
        const fallbackRadius = useLocationStore.getState().radiusKm;
        setMaxDistanceKm(
          Number.isFinite(paramRadius) && paramRadius >= 1 ? paramRadius : fallbackRadius
        );
      }
    }
  }, [
    params.query,
    params.categoryId,
    params.sortBy,
    params.radius,
    setSearchQuery,
    setSelectedCategoryId,
    setSortBy,
    setMaxDistanceKm,
  ]);

  // Sync active distance filter if user updates preferred radius in Settings
  useEffect(() => {
    if (prevSavedRadiusRef.current === savedRadiusKm) return;
    prevSavedRadiusRef.current = savedRadiusKm;
    if (maxDistanceKm !== null || sortBy === 'nearest') {
      setMaxDistanceKm(savedRadiusKm);
    }
  }, [maxDistanceKm, savedRadiusKm, setMaxDistanceKm, sortBy]);

  const {
    products,
    isLoading,
    isRefreshing,
    isLoadingMore,
    error,
    refreshProducts,
    loadMore,
    toggleFavorite,
  } = useDiscoverProducts();

  const hasCoords = isValidCoordinates(latitude, longitude);
  const needsLocation = sortBy === 'nearest' || maxDistanceKm !== null;

  const handleApplyFilters = (filters: {
    sortBy: typeof sortBy;
    condition: typeof conditionFilter;
    maxDistanceKm: typeof maxDistanceKm;
  }) => {
    setSortBy(filters.sortBy);
    setConditionFilter(filters.condition);
    setMaxDistanceKm(filters.maxDistanceKm);
    if (typeof filters.maxDistanceKm === 'number') {
      void setSavedRadiusKm(filters.maxDistanceKm, true);
    }
  };

  const handleIncreaseRadius = (nextRadiusKm: number) => {
    setMaxDistanceKm(nextRadiusKm);
    void setSavedRadiusKm(nextRadiusKm, true);
  };

  const openLocationPicker = (withRadius = false) => {
    setShowRadiusInModal(withRadius);
    setIsLocationModalOpen(true);
  };

  const handleUseGpsFromFallback = async () => {
    const res = await useCurrentGpsLocation({ syncBackend: true });
    if (!res.ok && (res.status === 'services_disabled' || res.status === 'denied')) {
      openLocationPicker(false);
    }
  };

  return (
    <View style={styles.container}>
      <StatusBar style="dark" />
      <SafeAreaView edges={['top']} style={styles.safeArea}>
        <DiscoverHeader
          onOpenFilter={openFilterModal}
          activeFilterCount={activeFilterCount}
        />

        {/* Location & Radius Bar */}
        <View style={styles.locationBar}>
          <TouchableOpacity
            style={styles.locationPill}
            onPress={() => openLocationPicker(false)}
            activeOpacity={0.75}
          >
            <Ionicons
              name={locationSource === 'gps' ? 'navigate' : 'location'}
              size={14}
              color={Colors.primary}
            />
            <Text style={styles.locationPillText} numberOfLines={1}>
              {maxDistanceKm !== null || sortBy === 'nearest'
                ? locationName || 'Set location'
                : 'Pakistan'}
            </Text>
            <Ionicons name="chevron-down" size={14} color={Colors.textSecondary} />
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.radiusPill}
            onPress={() => openLocationPicker(true)}
            activeOpacity={0.75}
          >
            <Ionicons name="radio-outline" size={14} color={Colors.primary} />
            <Text style={styles.radiusPillText}>
              {maxDistanceKm !== null ? `${maxDistanceKm} km` : 'Any distance'}
            </Text>
          </TouchableOpacity>
        </View>

        <CategoryFilterList
          activeCategory={activeCategory}
          onSelectCategory={setActiveCategory}
        />

        {error && (
          <TouchableOpacity style={styles.errorBanner} onPress={refreshProducts} activeOpacity={0.8}>
            <Text style={styles.errorText}>{error} Tap to retry.</Text>
          </TouchableOpacity>
        )}

        {needsLocation && !hasCoords ? (
          <View style={styles.fallbackCard}>
            <View style={styles.fallbackIcon}>
              <Ionicons name="location-outline" size={32} color={Colors.primary} />
            </View>
            <Text style={styles.fallbackTitle}>
              {gpsStatus === 'services_disabled'
                ? 'Location services are turned off'
                : gpsStatus === 'denied'
                  ? 'Location permission is disabled'
                  : 'Choose your location'}
            </Text>
            <Text style={styles.fallbackSubtitle}>
              {gpsStatus === 'services_disabled'
                ? 'Turn on device GPS or select a city manually to discover nearby swaps.'
                : gpsStatus === 'denied'
                  ? 'Allow location access or pick your city manually to see items near you.'
                  : 'Set your city or enable GPS to see nearby clothing swaps.'}
            </Text>
            <View style={styles.fallbackActions}>
              <TouchableOpacity
                style={styles.fallbackPrimaryBtn}
                onPress={() => void handleUseGpsFromFallback()}
                disabled={isLocating}
                activeOpacity={0.8}
              >
                {isLocating ? (
                  <ActivityIndicator size="small" color={Colors.textLight} />
                ) : (
                  <Text style={styles.fallbackPrimaryText}>Use Current GPS</Text>
                )}
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.fallbackSecondaryBtn}
                onPress={() => openLocationPicker(false)}
                activeOpacity={0.8}
              >
                <Text style={styles.fallbackSecondaryText}>Select City</Text>
              </TouchableOpacity>
              {(gpsStatus === 'denied' || gpsStatus === 'services_disabled') && (
                <TouchableOpacity onPress={() => void Linking.openSettings()}>
                  <Text style={styles.settingsLink}>Open Device Settings</Text>
                </TouchableOpacity>
              )}
            </View>
          </View>
        ) : isLoading && products.length === 0 ? (
          <View style={styles.loadingWrap}>
            <ActivityIndicator size="large" color={Colors.primary} />
          </View>
        ) : (
          <DiscoverProductList
            products={products}
            isRefreshing={isRefreshing}
            onRefresh={refreshProducts}
            onLoadMore={loadMore}
            isLoadingMore={isLoadingMore}
            onToggleFavorite={toggleFavorite}
            onSelectProduct={(product) =>
              router.push({ pathname: '/item-detail', params: { id: product.id } })
            }
            onResetFilters={resetFilters}
            activeRadiusKm={maxDistanceKm}
            onIncreaseRadius={handleIncreaseRadius}
            onChangeLocation={() => openLocationPicker(false)}
          />
        )}

        <DiscoverFilterModal
          visible={isFilterModalOpen}
          onClose={closeFilterModal}
          currentSortBy={sortBy}
          currentCondition={conditionFilter}
          currentMaxDistance={maxDistanceKm}
          onApply={handleApplyFilters}
          onReset={resetFilters}
        />

        <LocationPickerModal
          visible={isLocationModalOpen}
          onClose={() => setIsLocationModalOpen(false)}
          showRadiusSelector={showRadiusInModal}
          onLocationUpdated={() => {
            if (showRadiusInModal || sortBy === 'nearest' || maxDistanceKm !== null) {
              setMaxDistanceKm(useLocationStore.getState().radiusKm);
            }
          }}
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
  locationBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.xl,
    paddingBottom: Spacing.sm,
    gap: Spacing.sm,
  },
  locationPill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs + 3,
    borderRadius: Radius.full,
    backgroundColor: Colors.cardSubtle,
    borderWidth: 1,
    borderColor: Colors.borderLight,
  },
  locationPillText: {
    flex: 1,
    fontSize: Typography.fontSize.xs,
    fontWeight: Typography.fontWeight.semiBold,
    color: Colors.text,
  },
  radiusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs + 3,
    borderRadius: Radius.full,
    backgroundColor: Colors.cardSubtle,
    borderWidth: 1,
    borderColor: Colors.borderLight,
  },
  radiusPillText: {
    fontSize: Typography.fontSize.xs,
    fontWeight: Typography.fontWeight.bold,
    color: Colors.primary,
  },
  loadingWrap: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  errorBanner: {
    marginHorizontal: 20,
    marginBottom: 8,
    padding: 10,
    borderRadius: 10,
    backgroundColor: '#FEF2F2',
  },
  errorText: {
    color: '#B91C1C',
    fontSize: 13,
    textAlign: 'center',
  },
  fallbackCard: {
    marginHorizontal: Spacing.xl,
    marginTop: Spacing.xxl,
    padding: Spacing.xl,
    borderRadius: Radius.xl,
    backgroundColor: Colors.card,
    borderWidth: 1,
    borderColor: Colors.borderLight,
    alignItems: 'center',
  },
  fallbackIcon: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: Colors.cardSubtle,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.md,
  },
  fallbackTitle: {
    fontFamily: Typography.fontFamily.brand,
    fontSize: Typography.fontSize.lg,
    fontWeight: Typography.fontWeight.bold,
    color: Colors.text,
    textAlign: 'center',
    marginBottom: Spacing.xs,
  },
  fallbackSubtitle: {
    fontSize: Typography.fontSize.sm,
    color: Colors.textSecondary,
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: Spacing.lg,
  },
  fallbackActions: {
    width: '100%',
    gap: Spacing.sm,
    alignItems: 'center',
  },
  fallbackPrimaryBtn: {
    width: '100%',
    backgroundColor: Colors.primary,
    paddingVertical: Spacing.md,
    borderRadius: Radius.full,
    alignItems: 'center',
  },
  fallbackPrimaryText: {
    color: Colors.textLight,
    fontSize: Typography.fontSize.sm,
    fontWeight: Typography.fontWeight.semiBold,
  },
  fallbackSecondaryBtn: {
    width: '100%',
    backgroundColor: Colors.cardSubtle,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingVertical: Spacing.md,
    borderRadius: Radius.full,
    alignItems: 'center',
  },
  fallbackSecondaryText: {
    color: Colors.primary,
    fontSize: Typography.fontSize.sm,
    fontWeight: Typography.fontWeight.semiBold,
  },
  settingsLink: {
    marginTop: Spacing.xs,
    fontSize: Typography.fontSize.xs,
    color: Colors.textSecondary,
    textDecorationLine: 'underline',
  },
});
