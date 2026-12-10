import { useCallback, useEffect, useMemo, useState } from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { useAuthStore } from '@/features/auth/store/auth.store';
import { useDiscoverStore } from '@/features/discover/store/discover.store';
import { FALLBACK_AVATAR_IMAGE, resolveImageSource } from '@/services/api/itemMapper';
import { swapperOfWeekService } from '@/services/api/swapperOfWeek.service';
import { queryKeys } from '@/services/query/queryClient';
import {
  ProfileItem,
  ProfileReview,
  ProfileTabType,
  UserProfileData,
} from '../types/profile.types';
import { ProfileService } from '../services/profile.service';

export const useProfile = () => {
  const router = useRouter();
  const params = useLocalSearchParams<{ tab?: string }>();
  const authUser = useAuthStore((s) => s.user);
  const setFavoriteIds = useDiscoverStore((state) => state.setFavoriteIds);

  const [activeTab, setActiveTab] = useState<ProfileTabType>(
    params.tab === 'saved' ? 'saved' : params.tab === 'reviews' ? 'reviews' : 'items'
  );

  const fallbackUser = useMemo<UserProfileData>(
    () => ({
      id: String(authUser?.id || ''),
      name: authUser?.name || 'Member',
      username: authUser?.email ? `@${authUser.email.split('@')[0]}` : '',
      avatar: resolveImageSource(authUser?.profileImage, FALLBACK_AVATAR_IMAGE),
      isVerified: Boolean(authUser?.isVerified),
      stats: {
        swaps: Number(authUser?.stats?.completedSwaps ?? 0),
        listings: Number(authUser?.stats?.activeListings ?? 0),
        location: authUser?.location || 'Islamabad',
        avgRating:
          typeof authUser?.stats?.avgRating === 'number' ? authUser.stats.avgRating : null,
        reviewCount: Number(authUser?.stats?.reviewCount ?? 0),
      },
    }),
    [authUser]
  );

  const profileQuery = useQuery({
    queryKey: queryKeys.profile(authUser?.id),
    queryFn: async () => {
      const [u, my, saved, swappers] = await Promise.all([
        ProfileService.getUserProfile(),
        ProfileService.getMyItems(authUser!.id),
        ProfileService.getSavedItems(),
        swapperOfWeekService.getCurrentSwappers(false),
      ]);
      return {
        user: u,
        myItems: my,
        savedItems: saved,
        weeklyBadge: swapperOfWeekService.findUserBadge(swappers, u.id || authUser!.id),
      };
    },
    enabled: Boolean(authUser?.id),
    staleTime: 2 * 60 * 1000,
  });

  useEffect(() => {
    if (profileQuery.data?.savedItems) {
      setFavoriteIds(profileQuery.data.savedItems.map((item) => item.id));
    }
  }, [profileQuery.data?.savedItems, setFavoriteIds]);

  const reviewsQuery = useInfiniteQuery({
    queryKey: queryKeys.profileReviews(authUser?.id),
    initialPageParam: 1,
    queryFn: ({ pageParam }) =>
      ProfileService.getMyReviews(authUser!.id, Number(pageParam) || 1, 15),
    getNextPageParam: (lastPage) =>
      lastPage.currentPage < lastPage.totalPages ? lastPage.currentPage + 1 : undefined,
    enabled: Boolean(authUser?.id),
    staleTime: 2 * 60 * 1000,
  });

  useEffect(() => {
    if (params.tab === 'saved') {
      setActiveTab('saved');
    } else if (params.tab === 'reviews') {
      setActiveTab('reviews');
    } else if (params.tab === 'items') {
      setActiveTab('items');
    }
  }, [params.tab]);

  const reviews = useMemo<ProfileReview[]>(() => {
    if (!reviewsQuery.data?.pages) return [];
    const seen = new Set<string>();
    const combined: ProfileReview[] = [];
    for (const page of reviewsQuery.data.pages) {
      for (const rev of page.items) {
        if (!seen.has(rev.id)) {
          seen.add(rev.id);
          combined.push(rev);
        }
      }
    }
    return combined;
  }, [reviewsQuery.data?.pages]);

  const firstReviewPage = reviewsQuery.data?.pages?.[0];
  const avgRating = firstReviewPage?.avgRating ?? fallbackUser.stats.avgRating ?? null;
  const totalReviews = firstReviewPage?.totalReviews ?? fallbackUser.stats.reviewCount ?? 0;

  const loadMoreReviews = useCallback(async () => {
    if (!reviewsQuery.hasNextPage || reviewsQuery.isFetchingNextPage || reviewsQuery.isLoading) {
      return;
    }
    await reviewsQuery.fetchNextPage();
  }, [reviewsQuery]);

  const refreshData = useCallback(async () => {
    await Promise.all([profileQuery.refetch(), reviewsQuery.refetch()]);
  }, [profileQuery, reviewsQuery]);

  const handleSettingsPress = useCallback(() => {
    router.push('/settings');
  }, [router]);

  const handleProfileDetailPress = useCallback(() => {
    router.push('/profile-detail');
  }, [router]);

  const handleItemPress = useCallback(
    (item: ProfileItem) => {
      router.push({ pathname: '/item-detail', params: { id: item.id } });
    },
    [router]
  );

  const myItems = profileQuery.data?.myItems ?? [];
  const savedItems = profileQuery.data?.savedItems ?? [];

  return {
    user: profileQuery.data?.user ?? fallbackUser,
    activeTab,
    setActiveTab,
    items: activeTab === 'items' ? myItems : savedItems,
    reviews,
    avgRating,
    totalReviews,
    weeklyBadge: profileQuery.data?.weeklyBadge ?? null,
    hasMoreReviews: Boolean(reviewsQuery.hasNextPage),
    isLoadingReviewsMore: reviewsQuery.isFetchingNextPage,
    reviewsError: reviewsQuery.error
      ? (reviewsQuery.error as any)?.message || 'Unable to load reviews.'
      : null,
    loadMoreReviews,
    isLoading: !profileQuery.data && profileQuery.isLoading,
    isRefreshing: profileQuery.isRefetching && !profileQuery.isLoading,
    error: profileQuery.error
      ? (profileQuery.error as any)?.message || 'Unable to load profile data.'
      : null,
    refreshData,
    handleSettingsPress,
    handleProfileDetailPress,
    handleItemPress,
  };
};
