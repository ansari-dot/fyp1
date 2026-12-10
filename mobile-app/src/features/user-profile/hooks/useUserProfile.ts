import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'expo-router';
import { appDialog } from '@/components/OverlayProvider';
import { useAuthStore } from '@/features/auth/store/auth.store';
import {
  PublicUserListing,
  PublicUserProfile,
  PublicUserReview,
} from '../types/user-profile.types';
import { UserProfileService } from '../services/user-profile.service';

export const useUserProfile = (userId: string) => {
  const router = useRouter();
  const authUser = useAuthStore((s) => s.user);
  const isSelf = Boolean(authUser?.id && Number(authUser.id) === Number(userId));

  const [profile, setProfile] = useState<PublicUserProfile | null>(null);
  const [listings, setListings] = useState<PublicUserListing[]>([]);
  const [reviews, setReviews] = useState<PublicUserReview[]>([]);
  const [activeTab, setActiveTab] = useState<'listings' | 'reviews'>('listings');
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [isBlocked, setIsBlocked] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(
    async (refresh = false) => {
      if (!userId) {
        setError('Invalid user profile.');
        setIsLoading(false);
        return;
      }

      if (refresh) setIsRefreshing(true);
      else setIsLoading(true);
      setError(null);

      try {
        const [prof, blockedState] = await Promise.all([
          UserProfileService.getPublicProfile(userId),
          isSelf ? Promise.resolve(false) : UserProfileService.isUserBlocked(userId),
        ]);
        setProfile(prof);
        setIsBlocked(blockedState);

        if (prof.isProfilePublic || isSelf) {
          const [itemsRes, reviewsRes] = await Promise.all([
            UserProfileService.getUserListings(userId, isSelf),
            UserProfileService.getUserReviews(userId),
          ]);
          setListings(itemsRes);
          setReviews(reviewsRes);
        } else {
          setListings([]);
          setReviews([]);
        }
      } catch (err: any) {
        const blockedState = isSelf
          ? false
          : await UserProfileService.isUserBlocked(userId).catch(() => false);
        setIsBlocked(blockedState);
        setProfile(null);
        setListings([]);
        setReviews([]);
        setError(
          blockedState
            ? 'You have blocked this user.'
            : err?.status === 404
            ? 'This profile is unavailable or no longer active.'
            : err?.message || 'Unable to load user profile.'
        );
      } finally {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    },
    [isSelf, userId]
  );

  useEffect(() => {
    void load();
  }, [load]);

  const handleBack = useCallback(() => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/');
    }
  }, [router]);

  const handleBlockUser = useCallback(() => {
    if (isSelf || !userId) return;
    appDialog.confirm({
      title: `Block ${profile?.name || 'this user'}?`,
      message: 'You will no longer see their listings, send swaps, or exchange messages with them.',
      confirmText: 'Block User',
      destructive: true,
      onConfirm: async () => {
        try {
          await UserProfileService.blockUser(userId);
          setIsBlocked(true);
          setProfile(null);
          setListings([]);
          setError('You have blocked this user.');
          appDialog.success('User Blocked', 'You can unblock them later from this screen or settings.');
        } catch (err: any) {
          appDialog.error('Block Failed', err?.message || 'Unable to block user.');
        }
      },
    });
  }, [isSelf, profile?.name, userId]);

  const handleUnblockUser = useCallback(async () => {
    if (isSelf || !userId) return;
    try {
      await UserProfileService.unblockUser(userId);
      setIsBlocked(false);
      await load();
    } catch (err: any) {
      appDialog.error('Unblock Failed', err?.message || 'Unable to unblock user.');
    }
  }, [isSelf, load, userId]);

  const handleListingPress = useCallback(
    (item: PublicUserListing) => {
      router.push({ pathname: '/item-detail', params: { id: item.id } });
    },
    [router]
  );

  return {
    isSelf,
    profile,
    listings,
    reviews,
    activeTab,
    setActiveTab,
    isLoading,
    isRefreshing,
    isBlocked,
    error,
    refresh: () => load(true),
    handleBack,
    handleBlockUser,
    handleUnblockUser,
    handleListingPress,
  };
};
