import { apiClient } from '@/services/api/apiClient';
import {
  FALLBACK_AVATAR_IMAGE,
  getAllItemImageSources,
  getPrimaryItemImageUrl,
  normalizeConditionLabel,
  resolveImageSource,
  toUiGender,
} from '@/services/api/itemMapper';
import { formatDistanceLabel, getCurrentCoordinates } from '@/services/location/locationService';
import { ItemDetailModel, MySwapOfferItem } from '../types/item-detail.types';

export class ItemDetailService {
  public static async getItemDetail(
    itemId: string,
    isFavorite = false
  ): Promise<ItemDetailModel> {
    const [raw, coords] = await Promise.all([
      apiClient.get<any>(`/items/${itemId}`),
      getCurrentCoordinates().catch(() => null),
    ]);

    const owner = raw.owner || {};
    const hasEmbeddedStats =
      owner.avgRating !== undefined && owner.reviewCount !== undefined;
    let ownerRating = Number(owner.avgRating ?? 0);
    let reviewCount = Number(owner.reviewCount ?? 0);
    let swapsCompleted = Number(owner.swapsCompleted ?? 0);

    // Avoid redundant /users/:id round-trip when /items/:id already embeds owner rating stats
    if (owner.id && !hasEmbeddedStats) {
      const ownerProfile = await apiClient.get<any>(`/users/${owner.id}`).catch(() => null);
      if (ownerProfile?.stats) {
        ownerRating = Number(ownerProfile.stats.avgRating ?? ownerRating);
        reviewCount = Number(ownerProfile.stats.reviewCount ?? reviewCount);
        swapsCompleted = Number(ownerProfile.stats.completedSwaps ?? 0);
      }
    }

    const distanceLabel = formatDistanceLabel(raw.distanceKm, raw.location || owner.location);
    const meetupRange = coords ? `Preferred range within 10 km (${raw.location || 'Islamabad'})` : `Available around ${raw.location || owner.location || 'Islamabad'}`;

    return {
      id: String(raw.id),
      title: String(raw.title || 'Garment'),
      description: String(raw.description || 'No description provided.'),
      images: getAllItemImageSources(raw),
      category: String(raw.category?.name || 'Apparel'),
      size: String(raw.size || 'M'),
      condition: normalizeConditionLabel(raw.condition),
      swapsCount: Number(raw.swapsCount ?? raw.viewCount ?? 0),
      brand: raw.brand || undefined,
      color: raw.color || undefined,
      gender: toUiGender(raw.gender),
      sleeveLength: raw.sleeveLength || undefined,
      pattern: raw.pattern || undefined,
      occasion: raw.occasion || undefined,
      season: raw.season && raw.season !== 'undefined' ? raw.season : 'All Season',
      productType: raw.productType || undefined,
      department: raw.department || undefined,
      style: raw.style || undefined,
      fit: raw.fit || undefined,
      neckline: raw.neckline || undefined,
      length: raw.length || undefined,
      pieceCount: raw.pieceCount || undefined,
      location: String(raw.location || owner.location || 'Islamabad'),
      meetupRange,
      isAvailable: Boolean(raw.isAvailable ?? true),
      status: raw.status || 'available',
      isFavorite,
      owner: {
        id: String(owner.id || ''),
        name: String(owner.name || 'ReWearX Member'),
        username: owner.name ? `@${String(owner.name).toLowerCase().replace(/\s+/g, '')}` : undefined,
        avatar: resolveImageSource(owner.profileImage, FALLBACK_AVATAR_IMAGE),
        rating: ownerRating > 0 ? Number(ownerRating.toFixed(1)) : 0,
        reviewCount,
        swapsCompleted,
        location: String(owner.location || raw.location || 'Islamabad'),
        distance: distanceLabel,
        isFollowing: false,
      },
    };
  }

  public static async getMyOfferableItems(userId: number): Promise<MySwapOfferItem[]> {
    const rows = await apiClient.get<any[]>(`/items/user/${userId}?limit=50`);
    if (!Array.isArray(rows)) return [];
    return rows
      .filter((r) => Boolean(r.isAvailable) && r.status === 'available')
      .map((r) => ({
        id: String(r.id),
        title: String(r.title || 'Garment'),
        size: String(r.size || 'M'),
        condition: normalizeConditionLabel(r.condition),
        image: resolveImageSource(getPrimaryItemImageUrl(r)),
      }));
  }

  public static async createSwapProposal(payload: {
    receiverId: number;
    senderItemId: number;
    receiverItemId: number;
    message?: string;
  }): Promise<any> {
    return apiClient.post('/swaps', payload);
  }

  public static async findConversationWithOwner(ownerId: string): Promise<string | null> {
    const conversations = await apiClient.get<any[]>('/conversations?limit=50');
    if (!Array.isArray(conversations)) return null;
    const match = conversations.find((c) => {
      const sId = String(c?.swapRequest?.senderId || '');
      const rId = String(c?.swapRequest?.receiverId || '');
      return sId === ownerId || rId === ownerId;
    });
    return match ? String(match.id) : null;
  }

  public static async reportItem(payload: {
    reportedUserId: number;
    reportedItemId: number;
    reason: string;
    description?: string;
  }): Promise<any> {
    return apiClient.post('/reports', payload);
  }
}
