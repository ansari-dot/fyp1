import { apiClient } from '@/services/api/apiClient';
import {
  FALLBACK_AVATAR_IMAGE,
  getPrimaryItemImageUrl,
  normalizeConditionLabel,
  resolveImageSource,
} from '@/services/api/itemMapper';
import {
  PublicUserListing,
  PublicUserProfile,
  PublicUserReview,
} from '../types/user-profile.types';

export class UserProfileService {
  public static async getPublicProfile(userId: string): Promise<PublicUserProfile> {
    const raw = await apiClient.get<any>(`/users/${userId}`);
    const createdAt = raw?.createdAt ? new Date(raw.createdAt) : null;
    const joinedLabel =
      createdAt && !Number.isNaN(createdAt.getTime())
        ? `Joined ${createdAt.toLocaleDateString(undefined, { month: 'short', year: 'numeric' })}`
        : 'ReWearX Member';

    return {
      id: Number(raw.id),
      name: String(raw.name || 'ReWearX Member'),
      avatar: resolveImageSource(raw.profileImage, FALLBACK_AVATAR_IMAGE),
      bio: raw.bio || null,
      location: raw.showDistance === false ? null : raw.location || null,
      isProfilePublic: raw.isProfilePublic !== false,
      showDistance: raw.showDistance !== false,
      isVerified: Boolean(raw.isVerified),
      joinedLabel,
      stats: {
        activeListings: Number(raw.stats?.activeListings || 0),
        completedSwaps: Number(raw.stats?.completedSwaps || 0),
        avgRating: raw.stats?.avgRating !== null && raw.stats?.avgRating !== undefined
          ? Number(raw.stats.avgRating)
          : null,
        reviewCount: Number(raw.stats?.reviewCount || 0),
      },
    };
  }

  public static async getUserListings(userId: string, includeUnavailable = false): Promise<PublicUserListing[]> {
    const rows = await apiClient.get<any[]>(`/items/user/${userId}?limit=30`);
    if (!Array.isArray(rows)) return [];
    const filtered = includeUnavailable
      ? rows
      : rows.filter((item) => item?.isAvailable !== false && (item?.status || 'available') === 'available');

    return filtered.map((item) => ({
      id: String(item.id),
      title: String(item.title || 'Garment'),
      size: String(item.size || 'M'),
      condition: normalizeConditionLabel(item.condition),
      image: resolveImageSource(getPrimaryItemImageUrl(item)),
      status: String(item.status || 'available'),
    }));
  }

  public static async getUserReviews(userId: string): Promise<PublicUserReview[]> {
    const rows = await apiClient.get<any[]>(`/users/${userId}/reviews?limit=25`);
    if (!Array.isArray(rows)) return [];
    return rows.map((r) => ({
      id: String(r.id),
      reviewerName: String(r.reviewer?.name || 'ReWearX Member'),
      reviewerAvatar: resolveImageSource(r.reviewer?.profileImage, FALLBACK_AVATAR_IMAGE),
      rating: Number(r.rating || 5),
      comment: String(r.comment || ''),
      createdAt: r.createdAt ? new Date(r.createdAt).toLocaleDateString() : '',
    }));
  }

  public static async isUserBlocked(userId: string): Promise<boolean> {
    try {
      const blocked = await apiClient.get<any[]>('/users/me/blocked');
      if (!Array.isArray(blocked)) return false;
      return blocked.some((entry) => Number(entry.blockedId || entry.blockedUser?.id || entry.id) === Number(userId));
    } catch {
      return false;
    }
  }

  public static async blockUser(userId: string, reason?: string): Promise<void> {
    await apiClient.post(`/users/${userId}/block`, {
      reason: reason || 'Blocked from public profile',
    });
  }

  public static async unblockUser(userId: string): Promise<void> {
    await apiClient.delete(`/users/${userId}/block`);
  }
}
