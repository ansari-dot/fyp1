import { useCallback, useEffect, useState } from 'react';
import { appActionSheet, appDialog } from '@/components/OverlayProvider';
import { ActionSheetOption } from '@/components/ActionBottomSheet';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { socketService } from '@/services/socket/socketService';
import { useAuthStore } from '@/features/auth/store/auth.store';
import { SwapItem, SwapStatus } from '../types/swaps.types';
import { SwapsService } from '../services/swaps.service';

export const useSwaps = () => {
  const router = useRouter();
  const { swapId, reviewSwapId } = useLocalSearchParams<{ swapId?: string; reviewSwapId?: string }>();
  const authUser = useAuthStore((s) => s.user);
  const [activeStatus, setActiveStatus] = useState<SwapStatus>('all');
  const [swaps, setSwaps] = useState<SwapItem[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [isMutating, setIsMutating] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedSwap, setSelectedSwap] = useState<SwapItem | null>(null);
  const [confirmedSwap, setConfirmedSwap] = useState<(SwapItem & { conversationId?: string | number }) | null>(null);
  const [reviewModalSwap, setReviewModalSwap] = useState<SwapItem | null>(null);
  const [isSubmittingReview, setIsSubmittingReview] = useState(false);
  const [reviewError, setReviewError] = useState<string | null>(null);

  const loadSwaps = useCallback(
    async (refresh = false) => {
      if (!authUser?.id) {
        setSwaps([]);
        setIsLoading(false);
        setIsRefreshing(false);
        return;
      }

      if (refresh) setIsRefreshing(true);
      else setIsLoading(true);
      setError(null);

      try {
        const data = await SwapsService.getSwaps(authUser.id, activeStatus);
        setSwaps(data);
      } catch (err: any) {
        setError(err?.message || 'Unable to load swap requests.');
      } finally {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    },
    [activeStatus, authUser?.id]
  );

  useEffect(() => {
    void loadSwaps();
  }, [loadSwaps]);

  const handleBack = useCallback(() => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/profile');
    }
  }, [router]);

  const handleAcceptSwap = useCallback(
    async (swap: SwapItem) => {
      if (isMutating) return;
      setIsMutating(true);
      try {
        const updated = await SwapsService.updateSwapStatus(swap.id, 'accepted');
        await loadSwaps(true);
        setConfirmedSwap({
          ...swap,
          status: 'accepted',
          conversationId: (updated as any)?.conversationId,
        });
      } catch (err: any) {
        appDialog.error('Accept Failed', err?.message || 'Unable to accept swap request.');
      } finally {
        setIsMutating(false);
      }
    },
    [isMutating, loadSwaps]
  );

  const handleRejectSwap = useCallback(
    (swap: SwapItem) => {
      if (isMutating) return;
      appDialog.confirm({
        title: 'Decline Request',
        message: `Decline swap request with ${swap.senderName}?`,
        confirmText: 'Decline',
        destructive: true,
        onConfirm: async () => {
          setIsMutating(true);
          try {
            await SwapsService.updateSwapStatus(swap.id, 'rejected');
            await loadSwaps(true);
            appDialog.success('Swap Declined', 'The request has been declined.');
          } catch (err: any) {
            appDialog.error('Decline Failed', err?.message || 'Unable to decline swap.');
          } finally {
            setIsMutating(false);
          }
        },
      });
    },
    [isMutating, loadSwaps]
  );

  const handleCancelSwap = useCallback(
    (swap: SwapItem) => {
      if (isMutating) return;
      appDialog.confirm({
        title: 'Cancel Swap Request',
        message: `Withdraw your offer to ${swap.senderName}?`,
        confirmText: 'Cancel Request',
        cancelText: 'Keep',
        destructive: true,
        onConfirm: async () => {
          setIsMutating(true);
          try {
            await SwapsService.updateSwapStatus(swap.id, 'cancelled');
            await loadSwaps(true);
          } catch (err: any) {
            appDialog.error('Cancel Failed', err?.message || 'Unable to cancel swap.');
          } finally {
            setIsMutating(false);
          }
        },
      });
    },
    [isMutating, loadSwaps]
  );

  const handleCompleteSwap = useCallback(
    async (swap: SwapItem) => {
      if (isMutating) return;
      setIsMutating(true);
      try {
        const updated = await SwapsService.updateSwapStatus(swap.id, 'completed');
        await loadSwaps(true);
        if (updated?.status === 'completed') {
          appDialog.success('Swap Completed', `Trade with ${swap.senderName} is now complete!`);
          if (!swap.hasReviewed && swap.counterpartyId) {
            setReviewError(null);
            setReviewModalSwap({ ...swap, status: 'completed' });
          }
        } else {
          appDialog.info(
            'Confirmation Recorded',
            `Waiting for ${swap.senderName} to confirm exchange completion.`
          );
        }
      } catch (err: any) {
        appDialog.error('Update Failed', err?.message || 'Unable to confirm completion.');
      } finally {
        setIsMutating(false);
      }
    },
    [isMutating, loadSwaps]
  );

  const openReviewModal = useCallback((swap: SwapItem) => {
    if (swap.status !== 'completed' || swap.hasReviewed || !swap.counterpartyId) return;
    setReviewError(null);
    setReviewModalSwap(swap);
  }, []);

  const closeReviewModal = useCallback(() => {
    if (isSubmittingReview) return;
    setReviewModalSwap(null);
    setReviewError(null);
  }, [isSubmittingReview]);

  const handleSubmitReview = useCallback(
    async (rating: number, comment: string) => {
      if (!reviewModalSwap?.counterpartyId || isSubmittingReview) return;
      setIsSubmittingReview(true);
      setReviewError(null);
      try {
        await SwapsService.submitReview({
          swapRequestId: Number(reviewModalSwap.id),
          revieweeId: reviewModalSwap.counterpartyId,
          rating,
          comment: comment || undefined,
        });
        const reviewedId = reviewModalSwap.id;
        setSwaps((prev) =>
          prev.map((s) => (s.id === reviewedId ? { ...s, hasReviewed: true } : s))
        );
        setReviewModalSwap(null);
        await loadSwaps(true);
        appDialog.success('Review Submitted', `Your ${rating}-star review has been published!`);
      } catch (err: any) {
        if (err?.status === 409) {
          const reviewedId = reviewModalSwap.id;
          setSwaps((prev) =>
            prev.map((s) => (s.id === reviewedId ? { ...s, hasReviewed: true } : s))
          );
          setReviewModalSwap(null);
          appDialog.info('Already Reviewed', 'You have already submitted a review for this swap.');
        } else {
          setReviewError(err?.message || 'Could not submit review. Please try again.');
        }
      } finally {
        setIsSubmittingReview(false);
      }
    },
    [isSubmittingReview, loadSwaps, reviewModalSwap]
  );

  const handlePartnerPress = useCallback(
    (swap: SwapItem) => {
      if (!swap.counterpartyId) return;
      router.push({ pathname: '/user-profile', params: { id: String(swap.counterpartyId) } });
    },
    [router]
  );

  const handleOpenDispute = useCallback(
    (swap: SwapItem) => {
      router.push({ pathname: '/create-dispute', params: { swapId: swap.id } });
    },
    [router]
  );

  const handleSwapPress = useCallback(
    (swap: SwapItem) => {
      const actions: ActionSheetOption[] = [];

      if (swap.counterpartyId) {
        actions.push({
          id: 'partner',
          label: 'View Trader Profile',
          icon: 'person-outline',
          onPress: () => handlePartnerPress(swap),
        });
      }

      if (swap.conversationId) {
        actions.push({
          id: 'chat',
          label: 'Open Chat',
          icon: 'chatbubble-outline',
          onPress: () => router.push({ pathname: '/conversation', params: { id: swap.conversationId } }),
        });
      }

      if (swap.status === 'pending' && !swap.isIncoming) {
        actions.push({
          id: 'cancel',
          label: 'Cancel Swap Request',
          icon: 'close-circle-outline',
          destructive: true,
          onPress: () => handleCancelSwap(swap),
        });
      }

      if (swap.status === 'completed' && !swap.hasReviewed && swap.counterpartyId) {
        actions.push({
          id: 'review',
          label: 'Leave a Review',
          icon: 'star-outline',
          onPress: () => openReviewModal(swap),
        });
      }

      if (swap.status === 'accepted' || swap.status === 'completed') {
        actions.push({
          id: 'dispute',
          label: 'Open Swap Dispute',
          icon: 'warning-outline',
          destructive: true,
          onPress: () => handleOpenDispute(swap),
        });
      }

      if (actions.length === 0) return;

      appActionSheet.show({
        title: `Swap with ${swap.senderName}`,
        subtitle: `Status: ${swap.status}`,
        options: actions,
        cancelLabel: 'Close',
      });
    },
    [handleCancelSwap, handleOpenDispute, handlePartnerPress, openReviewModal, router]
  );

  useEffect(() => {
    const onSwapUpdated = () => {
      void loadSwaps(true);
    };
    const socket = socketService.getSocket();
    socket?.on('swap-request-updated', onSwapUpdated);
    return () => {
      socket?.off('swap-request-updated', onSwapUpdated);
    };
  }, [loadSwaps]);

  useEffect(() => {
    if (swapId && activeStatus !== 'all') {
      setActiveStatus('all');
    }
  }, [swapId]);

  useEffect(() => {
    if (!reviewSwapId || swaps.length === 0) return;
    const match = swaps.find((s) => String(s.id) === String(reviewSwapId));
    if (match && match.status === 'completed' && !match.hasReviewed && match.counterpartyId) {
      setReviewError(null);
      setReviewModalSwap(match);
    }
  }, [reviewSwapId, swaps]);

  const closeConfirmedSwap = useCallback(() => {
    setConfirmedSwap(null);
  }, []);

  const openChatForConfirmedSwap = useCallback(() => {
    const convId = confirmedSwap?.conversationId;
    setConfirmedSwap(null);
    if (convId) {
      router.push({ pathname: '/conversation', params: { id: String(convId) } } as any);
    } else {
      router.push('/chat');
    }
  }, [confirmedSwap, router]);

  return {
    activeStatus,
    setActiveStatus,
    swaps,
    highlightedSwapId: swapId ? String(swapId) : null,
    confirmedSwap,
    closeConfirmedSwap,
    openChatForConfirmedSwap,
    isLoading,
    isRefreshing,
    error,
    selectedSwap,
    setSelectedSwap,
    reviewModalSwap,
    isSubmittingReview,
    reviewError,
    openReviewModal,
    closeReviewModal,
    handleSubmitReview,
    refreshSwaps: () => loadSwaps(true),
    handleBack,
    handleAcceptSwap,
    handleRejectSwap,
    handleCompleteSwap,
    handlePartnerPress,
    handleSwapPress,
  };
};
