import { useCallback, useEffect, useMemo } from 'react';
import { useInfiniteQuery } from '@tanstack/react-query';
import { isValidCoordinates } from '@/services/location/locationService';
import { useLocationStore } from '@/services/location/locationStore';
import { queryKeys } from '@/services/query/queryClient';
import { DiscoverProduct } from '../types/discover.types';
import { DiscoverService } from '../services/discover.service';
import { useDiscoverStore } from '../store/discover.store';

export const useDiscoverProducts = () => {
  const activeCategory = useDiscoverStore((state) => state.activeCategory);
  const selectedCategoryId = useDiscoverStore((state) => state.selectedCategoryId);
  const sortBy = useDiscoverStore((state) => state.sortBy);
  const conditionFilter = useDiscoverStore((state) => state.conditionFilter);
  const maxDistanceKm = useDiscoverStore((state) => state.maxDistanceKm);
  const searchQuery = useDiscoverStore((state) => state.searchQuery);
  const favoriteIds = useDiscoverStore((state) => state.favoriteIds);
  const toggleFavorite = useDiscoverStore((state) => state.toggleFavorite);
  const syncFavorites = useDiscoverStore((state) => state.syncFavorites);

  const latitude = useLocationStore((state) => state.latitude);
  const longitude = useLocationStore((state) => state.longitude);
  const isLocationHydrated = useLocationStore((state) => state.isHydrated);
  const hasCoords = isValidCoordinates(latitude, longitude);
  const needsLocation = sortBy === 'nearest' || maxDistanceKm !== null;

  useEffect(() => {
    if (useDiscoverStore.getState().favoriteIds.length === 0) {
      void syncFavorites();
    }
  }, [syncFavorites]);

  const queryParams = useMemo(
    () => ({
      category: activeCategory,
      categoryId: selectedCategoryId,
      condition: conditionFilter,
      maxDistanceKm,
      sortBy,
      searchQuery,
      lat: hasCoords && latitude !== null ? Number(latitude.toFixed(3)) : null,
      lng: hasCoords && longitude !== null ? Number(longitude.toFixed(3)) : null,
    }),
    [
      activeCategory,
      selectedCategoryId,
      conditionFilter,
      maxDistanceKm,
      sortBy,
      searchQuery,
      hasCoords,
      latitude,
      longitude,
    ]
  );

  const canFetch = isLocationHydrated && !(needsLocation && !hasCoords);

  const discoverQuery = useInfiniteQuery({
    queryKey: queryKeys.discover(queryParams),
    initialPageParam: 1,
    queryFn: ({ pageParam }) =>
      DiscoverService.getProducts({
        category: activeCategory,
        categoryId: selectedCategoryId,
        condition: conditionFilter,
        maxDistanceKm,
        sortBy,
        searchQuery,
        lat: hasCoords ? latitude : null,
        lng: hasCoords ? longitude : null,
        page: Number(pageParam) || 1,
        limit: 20,
      }),
    getNextPageParam: (lastPage) =>
      lastPage.currentPage < lastPage.totalPages ? lastPage.currentPage + 1 : undefined,
    enabled: canFetch,
    staleTime: 90 * 1000,
    placeholderData: (prev) => prev,
  });

  const products = useMemo<DiscoverProduct[]>(() => {
    if (!canFetch || !discoverQuery.data?.pages) return [];
    const seen = new Set<string>();
    const combined: DiscoverProduct[] = [];
    for (const pageData of discoverQuery.data.pages) {
      for (const item of pageData.items) {
        if (!seen.has(item.id)) {
          seen.add(item.id);
          combined.push({
            ...item,
            isFavorite: favoriteIds.includes(item.id),
          });
        }
      }
    }
    return combined;
  }, [canFetch, discoverQuery.data?.pages, favoriteIds]);

  const loadMore = useCallback(() => {
    if (
      !discoverQuery.hasNextPage ||
      discoverQuery.isFetchingNextPage ||
      discoverQuery.isLoading
    ) {
      return;
    }
    void discoverQuery.fetchNextPage();
  }, [discoverQuery]);

  const refreshProducts = useCallback(async () => {
    await discoverQuery.refetch();
  }, [discoverQuery]);

  return {
    products,
    isLoading: canFetch && products.length === 0 && discoverQuery.isLoading,
    isRefreshing: discoverQuery.isRefetching && !discoverQuery.isFetchingNextPage,
    isLoadingMore: discoverQuery.isFetchingNextPage,
    hasMore: Boolean(discoverQuery.hasNextPage),
    error: discoverQuery.error
      ? (discoverQuery.error as any)?.message || 'Unable to load items.'
      : null,
    refreshProducts,
    loadMore,
    toggleFavorite,
  };
};
