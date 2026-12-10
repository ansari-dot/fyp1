import { useState, useCallback, useEffect } from 'react';
import { Share } from 'react-native';
import { appActionSheet, appDialog } from '@/components/OverlayProvider';
import { useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { useAuthStore } from '@/features/auth/store/auth.store';
import { useDiscoverStore } from '@/features/discover/store/discover.store';
import { invalidateAfterSwapMutation, queryKeys } from '@/services/query/queryClient';
import { ItemDetailService } from '../services/item-detail.service';
import { MySwapOfferItem } from '../types/item-detail.types';

export const useItemDetail = (itemId?: string) => {
  const router = useRouter();
  const authUser = useAuthStore((s) => s.user);
  const favoriteIds = useDiscoverStore((s) => s.favoriteIds);
  const toggleStoreFavorite = useDiscoverStore((s) => s.toggleFavorite);

  const [activeImageIndex, setActiveImageIndex] = useState(0);
  const [isFollowing, setIsFollowing] = useState(false);
  const [showSwapModal, setShowSwapModal] = useState(false);
  const [selectedOfferId, setSelectedOfferId] = useState<string | null>(null);
  const [swapNote, setSwapNote] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const itemQuery = useQuery({
    queryKey: queryKeys.itemDetail(itemId || ''),
    queryFn: () =>
      ItemDetailService.getItemDetail(
        itemId!,
        useDiscoverStore.getState().favoriteIds.includes(itemId!)
      ),
    enabled: Boolean(itemId),
    staleTime: 2 * 60 * 1000,
  });

  const offersQuery = useQuery<MySwapOfferItem[]>({
    queryKey: queryKeys.myOfferableItems(authUser?.id ?? 'anon'),
    queryFn: () => ItemDetailService.getMyOfferableItems(authUser!.id),
    enabled: Boolean(authUser?.id),
    staleTime: 3 * 60 * 1000,
  });

  useEffect(() => {
    setActiveImageIndex(0);
    setSelectedOfferId(null);
    setSwapNote('');
  }, [itemId]);

  const item = itemQuery.data ?? null;
  const myPieces = offersQuery.data ?? [];
  const isLoading = !item && itemQuery.isLoading;
  const error = !itemId
    ? 'Invalid item identifier.'
    : itemQuery.error
      ? (itemQuery.error as any)?.message || 'Unable to load item details.'
      : null;

  const loadDetail = useCallback(async () => {
    await Promise.all([itemQuery.refetch(), authUser?.id ? offersQuery.refetch() : Promise.resolve()]);
  }, [authUser?.id, itemQuery, offersQuery]);

  const isFavorite = item ? favoriteIds.includes(item.id) : false;

  const handleBack = useCallback(() => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/');
    }
  }, [router]);

  const handleToggleFavorite = useCallback(() => {
    if (!item) return;
    void toggleStoreFavorite(item.id);
  }, [item, toggleStoreFavorite]);

  const handleToggleFollow = useCallback(() => {
    setIsFollowing((prev) => !prev);
  }, []);

  const handleSelectImage = useCallback((index: number) => {
    setActiveImageIndex(index);
  }, []);

  const handleOpenSwapModal = useCallback(() => {
    if (!item) return;
    if (authUser?.id && String(authUser.id) === item.owner.id) {
      appDialog.info('Your Listing', 'You cannot propose a swap on your own item.');
      return;
    }
    if (!item.isAvailable || item.status !== 'available') {
      appDialog.warning('Unavailable', 'This garment is currently not available for swap.');
      return;
    }
    setShowSwapModal(true);
  }, [authUser?.id, item]);

  const handleCloseSwapModal = useCallback(() => {
    setShowSwapModal(false);
    setSelectedOfferId(null);
    setSwapNote('');
  }, []);

  const handleSelectOffer = useCallback((id: string) => {
    setSelectedOfferId(id);
  }, []);

  const handleSendSwapRequest = useCallback(async () => {
    if (!item || isSubmitting) return;
    if (!selectedOfferId) {
      appDialog.warning('Select an Item', 'Please pick one of your pieces to propose in exchange.');
      return;
    }

    setIsSubmitting(true);
    try {
      await ItemDetailService.createSwapProposal({
        receiverId: Number(item.owner.id),
        senderItemId: Number(selectedOfferId),
        receiverItemId: Number(item.id),
        ...(swapNote.trim() ? { message: swapNote.trim() } : {}),
      });

      setShowSwapModal(false);
      setSelectedOfferId(null);
      setSwapNote('');
      invalidateAfterSwapMutation();
      appDialog.success(
        'Swap Request Sent!',
        `Your offer has been submitted to ${item.owner.name}. You will be notified once they respond.`,
        [
          {
            text: 'View My Swaps',
            onPress: () => router.push('/my-swaps'),
          },
          { text: 'OK', style: 'cancel' },
        ]
      );
    } catch (err: any) {
      appDialog.error('Swap Request Failed', err?.message || 'Unable to send swap request.');
    } finally {
      setIsSubmitting(false);
    }
  }, [isSubmitting, item, router, selectedOfferId, swapNote]);

  const handleMessageOwner = useCallback(async () => {
    if (!item) return;
    if (authUser?.id && String(authUser.id) === item.owner.id) {
      appDialog.info('Your Listing', 'This is your own listing.');
      return;
    }

    try {
      const existingConvId = await ItemDetailService.findConversationWithOwner(item.owner.id);
      if (existingConvId) {
        router.push({ pathname: '/conversation', params: { id: existingConvId } });
        return;
      }

      appDialog.confirm({
        title: 'Propose a Swap First',
        message: `Direct chat with ${item.owner.name} unlocks once a swap request is accepted.`,
        confirmText: 'Propose Swap',
        onConfirm: handleOpenSwapModal,
      });
    } catch {
      handleOpenSwapModal();
    }
  }, [authUser?.id, handleOpenSwapModal, item, router]);

  const submitReport = useCallback(
    async (reason: string) => {
      if (!item) return;
      try {
        await ItemDetailService.reportItem({
          reportedUserId: Number(item.owner.id),
          reportedItemId: Number(item.id),
          reason,
        });
        appDialog.success('Report Submitted', 'Thank you. Our moderation team will review this listing.');
      } catch (err: any) {
        appDialog.error('Report Failed', err?.message || 'Could not submit report.');
      }
    },
    [item]
  );

  const handleViewOwnerProfile = useCallback(() => {
    if (!item?.owner?.id) return;
    router.push({ pathname: '/user-profile', params: { id: item.owner.id } });
  }, [item?.owner?.id, router]);

  const handleOpenOptions = useCallback(() => {
    if (!item) return;
    appActionSheet.show({
      title: item.title,
      subtitle: 'Listing options',
      options: [
        {
          id: 'share',
          label: 'Share Listing',
          icon: 'share-outline',
          onPress: async () => {
            try {
              await Share.share({
                message: `Check out ${item.title} on ReWearX! Available for clothing swap.`,
              });
            } catch {
              // dismissed
            }
          },
        },
        {
          id: 'profile',
          label: 'View Owner Profile',
          icon: 'person-outline',
          onPress: handleViewOwnerProfile,
        },
        {
          id: 'report',
          label: 'Report Item',
          icon: 'flag-outline',
          destructive: true,
          onPress: () => {
            appActionSheet.show({
              title: 'Report Reason',
              subtitle: 'Why are you reporting this listing?',
              options: [
                {
                  id: 'counterfeit',
                  label: 'Counterfeit / Misleading',
                  icon: 'alert-circle-outline',
                  onPress: () => void submitReport('Counterfeit or misleading listing'),
                },
                {
                  id: 'inappropriate',
                  label: 'Inappropriate Content',
                  icon: 'ban-outline',
                  onPress: () => void submitReport('Inappropriate item content'),
                },
                {
                  id: 'spam',
                  label: 'Spam / Unavailable',
                  icon: 'time-outline',
                  onPress: () => void submitReport('Spam or already unavailable'),
                },
              ],
            });
          },
        },
      ],
    });
  }, [handleViewOwnerProfile, item, submitReport]);

  const handleMeetupPress = useCallback(() => {
    if (!item) return;
    appDialog.info(
      'Meetup & Shipping',
      `• Location: ${item.location} (${item.meetupRange})\n• Verified public meetup zones available\n• Safe-swap guarantee enabled.`
    );
  }, [item]);

  return {
    item,
    isLoading,
    error,
    reloadDetail: loadDetail,
    activeImageIndex,
    isFavorite,
    isFollowing,
    showSwapModal,
    selectedOfferId,
    swapNote,
    setSwapNote,
    isSubmitting,
    myPieces,
    handleBack,
    handleToggleFavorite,
    handleToggleFollow,
    handleSelectImage,
    handleOpenSwapModal,
    handleCloseSwapModal,
    handleSelectOffer,
    handleSendSwapRequest,
    handleMessageOwner,
    handleOpenOptions,
    handleViewOwnerProfile,
    handleMeetupPress,
  };
};
