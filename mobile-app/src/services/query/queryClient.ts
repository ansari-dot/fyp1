import { QueryClient } from '@tanstack/react-query';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 2 * 60 * 1000, // 2 minutes fresh cache for instant screen revisits
      gcTime: 15 * 60 * 1000, // 15 minutes in-memory retention
      retry: 1,
      refetchOnWindowFocus: false,
      refetchOnReconnect: true,
    },
  },
});

export const queryKeys = {
  homeFeed: (
    userId: string | number | undefined,
    categoryId: string | undefined,
    lat: number | null,
    lng: number | null,
    radiusKm: number
  ) =>
    [
      'homeFeed',
      userId ?? 'anon',
      categoryId ?? 'all',
      lat !== null ? lat.toFixed(3) : 'nolat',
      lng !== null ? lng.toFixed(3) : 'nolng',
      radiusKm,
    ] as const,
  itemDetail: (itemId: string) => ['itemDetail', itemId] as const,
  myOfferableItems: (userId: string | number) => ['myOfferableItems', String(userId)] as const,
  discover: (params: Record<string, unknown>) => ['discover', params] as const,
  profile: (userId: string | number | undefined) => ['profile', String(userId ?? 'me')] as const,
  profileReviews: (userId: string | number | undefined) =>
    ['profileReviews', String(userId ?? 'me')] as const,
  publicProfile: (userId: string) => ['publicProfile', userId] as const,
  swappersOfWeek: () => ['swappersOfWeek'] as const,
};

export function invalidateAfterItemMutation(itemId?: string) {
  if (itemId) {
    void queryClient.invalidateQueries({ queryKey: queryKeys.itemDetail(itemId) });
  }
  void queryClient.invalidateQueries({ queryKey: ['homeFeed'] });
  void queryClient.invalidateQueries({ queryKey: ['discover'] });
  void queryClient.invalidateQueries({ queryKey: ['profile'] });
}

export function invalidateAfterSwapMutation() {
  void queryClient.invalidateQueries({ queryKey: ['homeFeed'] });
  void queryClient.invalidateQueries({ queryKey: ['profile'] });
  void queryClient.invalidateQueries({ queryKey: ['myOfferableItems'] });
}

export function clearUserQueryCache() {
  queryClient.clear();
}
