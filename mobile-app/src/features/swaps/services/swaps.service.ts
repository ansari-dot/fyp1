import { apiClient } from '@/services/api/apiClient';
import {
  FALLBACK_AVATAR_IMAGE,
  getPrimaryItemImageUrl,
  normalizeConditionLabel,
  resolveImageSource,
} from '@/services/api/itemMapper';
import { SwapItem, SwapPartyItem, SwapStatus } from '../types/swaps.types';

function mapPartyItem(rawItem: any): SwapPartyItem {
  if (!rawItem) {
    return {
      title: 'Removed Item',
      size: '-',
      condition: 'Good Condition',
      image: resolveImageSource(null),
    };
  }
  return {
    id: String(rawItem.id),
    title: String(rawItem.title || 'Garment'),
    size: String(rawItem.size || 'M'),
    condition: normalizeConditionLabel(rawItem.condition),
    image: resolveImageSource(getPrimaryItemImageUrl(rawItem)),
  };
}

function mapRawSwap(raw: any, myUserId: number): SwapItem {
  const isIncoming = Number(raw.receiverId) === Number(myUserId);
  const counterparty = isIncoming ? raw.sender : raw.receiver;
  const myRawItem = isIncoming ? raw.receiverItem : raw.senderItem;
  const theirRawItem = isIncoming ? raw.senderItem : raw.receiverItem;

  const isConfirmedByMe = isIncoming
    ? Boolean(raw.receiverConfirmedAt)
    : Boolean(raw.senderConfirmedAt);

  const hasReviewed = Array.isArray(raw.reviews)
    ? raw.reviews.some((r: any) => Number(r.reviewerId) === Number(myUserId))
    : false;

  return {
    id: String(raw.id),
    counterpartyId: counterparty?.id ? Number(counterparty.id) : undefined,
    conversationId: raw.conversation?.id ? String(raw.conversation.id) : undefined,
    senderName: String(counterparty?.name || 'ReWearX Member'),
    senderAvatar: resolveImageSource(counterparty?.profileImage, FALLBACK_AVATAR_IMAGE),
    myItem: mapPartyItem(myRawItem),
    theirItem: mapPartyItem(theirRawItem),
    status: raw.status || 'pending',
    isIncoming,
    isConfirmedByMe,
    hasReviewed,
    message: raw.message || undefined,
    createdAt: raw.createdAt ? new Date(raw.createdAt).toLocaleDateString() : '',
  };
}

export class SwapsService {
  public static async getSwaps(
    myUserId: number,
    status: SwapStatus = 'all'
  ): Promise<SwapItem[]> {
    const params = new URLSearchParams({ limit: '50' });
    if (status !== 'all') {
      params.set('status', status);
    }

    const rows = await apiClient.get<any[]>(`/swaps?${params.toString()}`);
    if (!Array.isArray(rows)) return [];
    return rows.map((r) => mapRawSwap(r, myUserId));
  }

  public static async updateSwapStatus(
    id: string,
    status: 'accepted' | 'rejected' | 'cancelled' | 'completed'
  ): Promise<any> {
    return apiClient.put(`/swaps/${id}/status`, { status });
  }

  public static async submitReview(payload: {
    swapRequestId: number;
    revieweeId: number;
    rating: number;
    comment?: string;
  }): Promise<any> {
    return apiClient.post('/reviews', payload);
  }

  public static async openDispute(payload: {
    swapRequestId: number;
    reason:
      | 'item_not_as_described'
      | 'damaged_item'
      | 'fake_brand'
      | 'missing_item'
      | 'never_shipped'
      | 'other';
    description: string;
  }): Promise<any> {
    const form = new FormData();
    form.append('swapRequestId', String(payload.swapRequestId));
    form.append('reason', payload.reason);
    form.append('description', payload.description);
    return apiClient.post('/disputes', form);
  }
}
