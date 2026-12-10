import { apiClient } from '@/services/api/apiClient';
import {
  getPrimaryItemImageUrl,
  normalizeConditionLabel,
  resolveImageSource,
} from '@/services/api/itemMapper';
import { ListingItem, ListingStatus } from '../types/listings.types';

function mapRawListing(raw: any): ListingItem {
  const rawStatus = raw.status || (raw.isAvailable ? 'available' : 'pending');
  const status: 'available' | 'pending' | 'swapped' =
    rawStatus === 'swapped'
      ? 'swapped'
      : rawStatus === 'available'
        ? 'available'
        : 'pending';

  return {
    id: String(raw.id),
    title: String(raw.title || 'Garment'),
    size: String(raw.size || 'M'),
    condition: normalizeConditionLabel(raw.condition),
    category: String(raw.category?.name || 'Apparel'),
    status,
    swapsCount: Number(raw.swapsCount ?? 0),
    viewCount: Number(raw.viewCount ?? 0),
    image: resolveImageSource(getPrimaryItemImageUrl(raw)),
    createdAt: raw.createdAt
      ? new Date(raw.createdAt).toLocaleDateString()
      : '',
  };
}

export class ListingsService {
  public static async getListings(
    userId: number,
    status: ListingStatus = 'all'
  ): Promise<ListingItem[]> {
    const rows = await apiClient.get<any[]>(`/items/user/${userId}?limit=50`);
    const mapped = (Array.isArray(rows) ? rows : [])
      .filter((r) => r.status !== 'unavailable')
      .map(mapRawListing);

    if (status !== 'all') {
      return mapped.filter((item) => item.status === status);
    }
    return mapped;
  }

  public static async updateAvailability(
    id: string,
    nextStatus: 'available' | 'pending'
  ): Promise<void> {
    await apiClient.put(`/items/${id}`, {
      isAvailable: nextStatus === 'available',
      status: nextStatus,
    });
  }

  public static async deleteListing(id: string): Promise<void> {
    await apiClient.delete(`/items/${id}`);
  }
}
