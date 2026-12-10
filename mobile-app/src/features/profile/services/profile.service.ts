import { apiClient } from '@/services/api/apiClient';
import {
  FALLBACK_AVATAR_IMAGE,
  getPrimaryItemImageUrl,
  normalizeConditionLabel,
  resolveImageSource,
} from '@/services/api/itemMapper';
import { useAuthStore } from '@/features/auth/store/auth.store';
import { AuthUser } from '@/features/auth/types/auth.types';
import {
  ProfileItem,
  ProfileReview,
  ProfileReviewsResult,
  UserProfileData,
} from '../types/profile.types';

function mapRawProfileItem(raw: any): ProfileItem {
  return {
    id: String(raw.id),
    title: String(raw.title || 'Garment'),
    size: String(raw.size || 'M'),
    condition: normalizeConditionLabel(raw.condition),
    swapsCount: Number(raw.swapsCount ?? raw.viewCount ?? 0),
    image: resolveImageSource(getPrimaryItemImageUrl(raw)),
  };
}

function mapAuthUserToProfileData(authUser: AuthUser): UserProfileData {
  const emailHandle = authUser.email ? authUser.email.split('@')[0] : 'member';
  return {
    id: String(authUser.id),
    name: authUser.name || 'ReWearX Member',
    username: `@${emailHandle}`,
    avatar: resolveImageSource(authUser.profileImage, FALLBACK_AVATAR_IMAGE),
    isVerified: Boolean(authUser.isVerified),
    stats: {
      swaps: Number(authUser.stats?.completedSwaps ?? 0),
      listings: Number(authUser.stats?.activeListings ?? 0),
      location: authUser.location || 'Islamabad',
      avgRating:
        typeof authUser.stats?.avgRating === 'number' ? authUser.stats.avgRating : null,
      reviewCount: Number(authUser.stats?.reviewCount ?? 0),
    },
  };
}

export class ProfileService {
  public static async getUserProfile(): Promise<UserProfileData> {
    const freshUser = await apiClient.get<AuthUser>('/users/me');
    useAuthStore.getState().setUser(freshUser);
    return mapAuthUserToProfileData(freshUser);
  }

  public static async getMyItems(userId: number): Promise<ProfileItem[]> {
    const rows = await apiClient.get<any[]>(`/items/user/${userId}?limit=50`);
    if (!Array.isArray(rows)) return [];
    return rows.filter((r) => r.status !== 'unavailable').map(mapRawProfileItem);
  }

  public static async getSavedItems(): Promise<ProfileItem[]> {
    const rows = await apiClient.get<any[]>('/saved?limit=100');
    if (!Array.isArray(rows)) return [];
    return rows.map(mapRawProfileItem);
  }

  public static async getMyReviews(
    userId: number,
    page = 1,
    limit = 15
  ): Promise<ProfileReviewsResult> {
    const raw = await apiClient.requestRaw<any>(
      `/users/${userId}/reviews?page=${page}&limit=${limit}`,
      { method: 'GET' }
    );
    const rows = Array.isArray(raw?.data) ? raw.data : [];
    const pagination = raw?.pagination || {};
    const aggregate = pagination?.aggregate || {};

    const items: ProfileReview[] = rows.map((r: any) => ({
      id: String(r.id),
      reviewerName: String(r.reviewer?.name || 'ReWearX Member'),
      reviewerAvatar: resolveImageSource(r.reviewer?.profileImage, FALLBACK_AVATAR_IMAGE),
      rating: Number(r.rating || 5),
      comment: String(r.comment || ''),
      createdAt: r.createdAt ? new Date(r.createdAt).toLocaleDateString() : '',
    }));

    return {
      items,
      avgRating:
        aggregate?.avgRating !== undefined && aggregate?.avgRating !== null
          ? Number(aggregate.avgRating)
          : null,
      totalReviews: Number(aggregate?.totalReviews ?? pagination?.totalItems ?? items.length),
      currentPage: Number(pagination?.currentPage ?? page),
      totalPages: Number(pagination?.totalPages ?? 1),
    };
  }
}
