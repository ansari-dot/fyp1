import { apiClient } from '@/services/api/apiClient';
import {
  FALLBACK_AVATAR_IMAGE,
  getPrimaryItemImageUrl,
  normalizeConditionLabel,
  resolveImageSource,
} from '@/services/api/itemMapper';
import { formatDistanceLabel, isValidCoordinates } from '@/services/location/locationService';
import { useLocationStore } from '@/services/location/locationStore';
import { swapperOfWeekService } from '@/services/api/swapperOfWeek.service';
import { DiscoverService } from '@/features/discover/services/discover.service';
import { DiscoverProduct } from '@/features/discover/types/discover.types';
import {
  Category,
  CategoryIconType,
  NearbySwapItem,
  Product,
  PromotionalBannerData,
  SwapperOfWeekItem,
} from '../types';

const DEFAULT_PROMO_BANNER_IMAGE = require('@/assets/images/banner1.png');

function inferCategoryIcon(name: string): CategoryIconType {
  const lower = String(name || '').toLowerCase();
  if (lower.includes('dress') || lower.includes('women') || lower.includes('skirt')) return 'dress';
  if (lower.includes('shoe') || lower.includes('sneaker') || lower.includes('boot')) return 'shoes';
  if (lower.includes('bag') || lower.includes('accessor') || lower.includes('watch')) return 'bag';
  if (lower.includes('shirt') || lower.includes('top') || lower.includes('men') || lower.includes('jacket')) return 'shirt';
  return 'hanger';
}

function mapRawItemToHomeProduct(raw: any, savedSet: Set<string>): Product {
  const id = String(raw.id);
  const owner = raw.owner || {};
  return {
    id,
    title: String(raw.title || 'Garment'),
    size: String(raw.size || 'M'),
    condition: normalizeConditionLabel(raw.condition),
    swapsCount: Number(raw.swapsCount ?? raw.viewCount ?? 0),
    image: resolveImageSource(getPrimaryItemImageUrl(raw)),
    owner: {
      name: String(owner.name || 'ReWearX User'),
      avatar: resolveImageSource(owner.profileImage, FALLBACK_AVATAR_IMAGE),
      distance: formatDistanceLabel(raw.distanceKm, raw.location || owner.location),
    },
    isFavorite: savedSet.has(id),
  };
}

function mapRawItemToNearby(raw: any, savedSet: Set<string>): NearbySwapItem {
  const id = String(raw.id);
  return {
    id,
    title: String(raw.title || 'Garment'),
    image: resolveImageSource(getPrimaryItemImageUrl(raw)),
    isFavorite: savedSet.has(id),
  };
}

export class HomeService {
  public static async fetchHomeFeed(
    categoryId?: string,
    forceRefresh = false
  ): Promise<{
    categories: Category[];
    banners: PromotionalBannerData[];
    recommendedProducts: Product[];
    nearbySwaps: NearbySwapItem[];
    swappersOfWeek: SwapperOfWeekItem[];
    savedIds: string[];
    unreadCount: number;
  }> {
    const locState = useLocationStore.getState();
    const hasCoords = isValidCoordinates(locState.latitude, locState.longitude);
    const radiusKm = locState.radiusKm || 10;

    const parsedCatId = categoryId ? Number(categoryId) : undefined;
    const itemsQuery =
      parsedCatId && Number.isInteger(parsedCatId)
        ? `/items?limit=10&categoryId=${parsedCatId}`
        : '/items?limit=10';

    const catSuffix = parsedCatId && Number.isInteger(parsedCatId) ? `&categoryId=${parsedCatId}` : '';
    const nearbyQuery = hasCoords
      ? `/items/nearby?lat=${locState.latitude}&lng=${locState.longitude}&radius=${radiusKm}&limit=8${catSuffix}`
      : null;

    const [
      categoriesRes,
      bannersRes,
      recsRes,
      fallbackItemsRes,
      nearbyRes,
      swappersRes,
      savedRes,
      unreadRes,
    ] = await Promise.all([
      apiClient.get<any[]>('/categories').catch(() => []),
      apiClient.get<any[]>('/hero-banners/active').catch(() => []),
      parsedCatId
        ? Promise.resolve(null)
        : apiClient.get<any[]>('/recommendations?limit=10').catch(() => null),
      parsedCatId ? apiClient.get<any[]>(itemsQuery).catch(() => []) : Promise.resolve([]),
      nearbyQuery ? apiClient.get<any[]>(nearbyQuery).catch(() => []) : Promise.resolve([]),
      swapperOfWeekService.getCurrentSwappers(forceRefresh),
      apiClient.get<any[]>('/saved?limit=100').catch(() => []),
      apiClient.get<{ unreadCount?: number; count?: number }>('/notifications/unread-count').catch(() => ({})),
    ]);

    const savedIds = Array.isArray(savedRes)
      ? savedRes.map((item) => String(item.id)).filter(Boolean)
      : [];
    const savedSet = new Set(savedIds);

    const categories: Category[] = Array.isArray(categoriesRes)
      ? categoriesRes.map((c) => ({
          id: String(c.id),
          name: String(c.name || 'Category'),
          iconType: inferCategoryIcon(c.name),
        }))
      : [];

    const banners: PromotionalBannerData[] = Array.isArray(bannersRes)
      ? bannersRes.map((b) => ({
          id: String(b.id),
          tag: 'FEATURED',
          title: String(b.title || 'Refresh Your Wardrobe'),
          description: String(b.subtitle || 'Trade clothes sustainably with local members.'),
          ctaText: 'Start Swapping',
          image: b.imageUrl ? { uri: b.imageUrl } : DEFAULT_PROMO_BANNER_IMAGE,
        }))
      : [];

    const rawRecItems: any[] =
      !parsedCatId && Array.isArray(recsRes)
        ? recsRes.map((r) => r.item || r).filter((it) => it && it.id)
        : Array.isArray(fallbackItemsRes)
          ? fallbackItemsRes
          : [];

    const recommendedProducts = rawRecItems.map((item) => mapRawItemToHomeProduct(item, savedSet));
    const nearbySwaps = (Array.isArray(nearbyRes) ? nearbyRes : []).map((item) =>
      mapRawItemToNearby(item, savedSet)
    );

    const swappersOfWeek: SwapperOfWeekItem[] = (Array.isArray(swappersRes) ? swappersRes : []).map(
      (s) => ({
        id: String(s.id),
        name: s.name,
        username: s.username,
        avatar: resolveImageSource(s.image, FALLBACK_AVATAR_IMAGE),
        swaps: s.swaps,
        rating: s.rating,
        rank: s.rank,
        badge: s.badge,
      })
    );

    const unreadCount = Number(
      (unreadRes as any)?.unreadCount ?? (unreadRes as any)?.count ?? 0
    );

    return {
      categories,
      banners,
      recommendedProducts,
      nearbySwaps,
      swappersOfWeek,
      savedIds,
      unreadCount,
    };
  }

  public static async quickSearch(
    query: string,
    categoryId?: string
  ): Promise<DiscoverProduct[]> {
    const trimmed = query.trim();
    if (trimmed.length < 2) return [];

    const locState = useLocationStore.getState();
    const hasCoords = isValidCoordinates(locState.latitude, locState.longitude);
    const parsedCatId = categoryId ? Number(categoryId) : undefined;

    const result = await DiscoverService.getProducts({
      category: 'All',
      categoryId: parsedCatId && Number.isInteger(parsedCatId) ? parsedCatId : null,
      condition: null,
      maxDistanceKm: null,
      sortBy: 'recent',
      searchQuery: trimmed,
      lat: hasCoords ? locState.latitude : null,
      lng: hasCoords ? locState.longitude : null,
      page: 1,
      limit: 6,
    });
    return result.items;
  }
}
