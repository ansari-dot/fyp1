import { useCallback, useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Category,
  NearbySwapItem,
  Product,
  UserProfile,
} from '../types';
import { HomeService } from '../services/home.service';
import { useAuthStore } from '@/features/auth/store/auth.store';
import { useDiscoverStore } from '@/features/discover/store/discover.store';
import { DiscoverProduct } from '@/features/discover/types/discover.types';
import { FALLBACK_AVATAR_IMAGE, resolveImageSource } from '@/services/api/itemMapper';
import { useLocationStore } from '@/services/location/locationStore';
import { queryKeys } from '@/services/query/queryClient';

export const useHomeData = () => {
  const authUser = useAuthStore((s) => s.user);
  const favoriteIds = useDiscoverStore((s) => s.favoriteIds);
  const setFavoriteIds = useDiscoverStore((s) => s.setFavoriteIds);
  const toggleStoreFavorite = useDiscoverStore((s) => s.toggleFavorite);

  const latitude = useLocationStore((s) => s.latitude);
  const longitude = useLocationStore((s) => s.longitude);
  const radiusKm = useLocationStore((s) => s.radiusKm);
  const isLocationHydrated = useLocationStore((s) => s.isHydrated);

  const [selectedCategoryId, setSelectedCategoryId] = useState<string | undefined>();
  const [searchQuery, setSearchQuery] = useState('');
  const [quickSearchResults, setQuickSearchResults] = useState<DiscoverProduct[]>([]);
  const [isSearching, setIsSearching] = useState(false);

  const feedQuery = useQuery({
    queryKey: queryKeys.homeFeed(authUser?.id, selectedCategoryId, latitude, longitude, radiusKm),
    queryFn: () => HomeService.fetchHomeFeed(selectedCategoryId, false),
    enabled: Boolean(authUser && isLocationHydrated),
    staleTime: 2 * 60 * 1000,
    placeholderData: (prev) => prev,
  });

  useEffect(() => {
    if (feedQuery.data?.savedIds) {
      setFavoriteIds(feedQuery.data.savedIds);
    }
  }, [feedQuery.data?.savedIds, setFavoriteIds]);

  const unreadCount = feedQuery.data?.unreadCount ?? 0;

  const user = useMemo<UserProfile>(() => {
    const firstName = authUser?.name ? authUser.name.split(' ')[0] : 'Friend';
    const hour = new Date().getHours();
    const greeting =
      hour < 12 ? 'Good morning,' : hour < 18 ? 'Good afternoon,' : 'Good evening,';
    return {
      name: firstName,
      greeting,
      avatar: resolveImageSource(authUser?.profileImage, FALLBACK_AVATAR_IMAGE),
      hasUnreadNotifications: unreadCount > 0,
    };
  }, [authUser, unreadCount]);

  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (trimmed.length < 2) {
      setQuickSearchResults([]);
      setIsSearching(false);
      return;
    }

    let cancelled = false;
    setIsSearching(true);
    const timer = setTimeout(() => {
      void HomeService.quickSearch(trimmed, selectedCategoryId)
        .then((items) => {
          if (!cancelled) setQuickSearchResults(items);
        })
        .catch(() => {
          if (!cancelled) setQuickSearchResults([]);
        })
        .finally(() => {
          if (!cancelled) setIsSearching(false);
        });
    }, 300);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [searchQuery, selectedCategoryId]);

  const rawRecommended = feedQuery.data?.recommendedProducts ?? [];
  const rawNearby = feedQuery.data?.nearbySwaps ?? [];

  const recommendedProducts = useMemo(
    () =>
      rawRecommended.map((item) => ({
        ...item,
        isFavorite: favoriteIds.includes(item.id),
      })),
    [rawRecommended, favoriteIds]
  );

  const nearbySwaps = useMemo(
    () =>
      rawNearby.map((item) => ({
        ...item,
        isFavorite: favoriteIds.includes(item.id),
      })),
    [rawNearby, favoriteIds]
  );

  const toggleRecommendedFavorite = useCallback(
    (product: Product) => {
      void toggleStoreFavorite(product.id);
    },
    [toggleStoreFavorite]
  );

  const toggleNearbyFavorite = useCallback(
    (item: NearbySwapItem) => {
      void toggleStoreFavorite(item.id);
    },
    [toggleStoreFavorite]
  );

  const selectCategory = useCallback((category: Category) => {
    setSelectedCategoryId((prev) => (prev === category.id ? undefined : category.id));
  }, []);

  const refreshHome = useCallback(async () => {
    await HomeService.fetchHomeFeed(selectedCategoryId, true).then((fresh) => {
      setFavoriteIds(fresh.savedIds);
    }).catch(() => {});
    await feedQuery.refetch();
  }, [feedQuery, selectedCategoryId, setFavoriteIds]);

  return {
    user,
    categories: feedQuery.data?.categories ?? [],
    selectedCategoryId,
    selectCategory,
    searchQuery,
    setSearchQuery,
    quickSearchResults,
    isSearching,
    banners: feedQuery.data?.banners ?? [],
    recommendedProducts,
    toggleRecommendedFavorite,
    nearbySwaps,
    toggleNearbyFavorite,
    swappersOfWeek: feedQuery.data?.swappersOfWeek ?? [],
    isLoading: !feedQuery.data && feedQuery.isLoading,
    isRefreshing: feedQuery.isRefetching && !feedQuery.isLoading,
    error: feedQuery.error
      ? (feedQuery.error as any)?.message || 'Unable to load home feed.'
      : null,
    refreshHome,
  };
};
