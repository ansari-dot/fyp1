import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'expo-router';
import { appDialog } from '@/components/OverlayProvider';
import { invalidateAfterItemMutation } from '@/services/query/queryClient';
import { useAuthStore } from '@/features/auth/store/auth.store';
import { ListingItem, ListingStatus } from '../types/listings.types';
import { ListingsService } from '../services/listings.service';

export const useListings = () => {
  const router = useRouter();
  const authUser = useAuthStore((s) => s.user);
  const [activeStatus, setActiveStatus] = useState<ListingStatus>('all');
  const [listings, setListings] = useState<ListingItem[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedListing, setSelectedListing] = useState<ListingItem | null>(null);
  const [isActionModalVisible, setIsActionModalVisible] = useState<boolean>(false);

  const loadListings = useCallback(
    async (refresh = false) => {
      if (!authUser?.id) {
        setListings([]);
        setIsLoading(false);
        setIsRefreshing(false);
        return;
      }

      if (refresh) setIsRefreshing(true);
      else setIsLoading(true);
      setError(null);

      try {
        const data = await ListingsService.getListings(authUser.id, activeStatus);
        setListings(data);
      } catch (err: any) {
        setError(err?.message || 'Unable to load your listings.');
      } finally {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    },
    [activeStatus, authUser?.id]
  );

  useEffect(() => {
    void loadListings();
  }, [loadListings]);

  const handleBack = useCallback(() => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/profile');
    }
  }, [router]);

  const handleAddNewListing = useCallback(() => {
    router.push('/swaps');
  }, [router]);

  const handleOpenActionMenu = useCallback((item: ListingItem) => {
    setSelectedListing(item);
    setIsActionModalVisible(true);
  }, []);

  const handleCloseActionMenu = useCallback(() => {
    setIsActionModalVisible(false);
    setSelectedListing(null);
  }, []);

  const handleToggleStatus = useCallback(async () => {
    if (!selectedListing) return;
    const target = selectedListing;
    const nextStatus = target.status === 'available' ? 'pending' : 'available';

    try {
      await ListingsService.updateAvailability(target.id, nextStatus);
      setListings((prev) =>
        prev.map((item) => (item.id === target.id ? { ...item, status: nextStatus } : item))
      );
      invalidateAfterItemMutation(target.id);
      handleCloseActionMenu();
      appDialog.success(
        'Status Updated',
        `Listing marked as ${nextStatus === 'available' ? 'Active' : 'Pending'}.`
      );
    } catch (err: any) {
      appDialog.error('Update Failed', err?.message || 'Could not update listing status.');
    }
  }, [selectedListing, handleCloseActionMenu]);

  const handleDeleteListing = useCallback(() => {
    if (!selectedListing) return;
    const target = selectedListing;

    appDialog.confirm({
      title: 'Delete Listing',
      message: `Are you sure you want to delete "${target.title}"?`,
      confirmText: 'Delete',
      destructive: true,
      onConfirm: async () => {
        try {
          await ListingsService.deleteListing(target.id);
          setListings((prev) => prev.filter((item) => item.id !== target.id));
          invalidateAfterItemMutation(target.id);
          handleCloseActionMenu();
          appDialog.success('Listing Deleted', 'The listing has been removed from your wardrobe.');
        } catch (err: any) {
          appDialog.error('Delete Failed', err?.message || 'Could not delete listing.');
        }
      },
    });
  }, [selectedListing, handleCloseActionMenu]);

  return {
    activeStatus,
    setActiveStatus,
    listings,
    isLoading,
    isRefreshing,
    error,
    selectedListing,
    isActionModalVisible,
    refreshListings: () => loadListings(true),
    handleBack,
    handleAddNewListing,
    handleOpenActionMenu,
    handleCloseActionMenu,
    handleToggleStatus,
    handleDeleteListing,
  };
};
