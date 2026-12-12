import { NotificationItem, NotificationType } from '../types/notifications.types';
import { apiClient } from '@/services/api/apiClient';

function parseNotificationData(raw: unknown): Record<string, any> {
  if (!raw) return {};
  if (typeof raw === 'string') {
    try {
      return JSON.parse(raw);
    } catch {
      return {};
    }
  }
  if (typeof raw === 'object') {
    return raw as Record<string, any>;
  }
  return {};
}

function mapNotificationType(rawType: string | undefined): NotificationType {
  switch (rawType) {
    case 'swap_request':
    case 'swap_accepted':
    case 'swap_rejected':
    case 'listing_update':
    case 'account':
      return rawType;
    case 'swap_completed':
    case 'swap_cancelled':
    case 'swap_pending_completion':
    case 'item_saved':
      return 'listing_update';
    default:
      return 'account';
  }
}

function formatSectionAndTimeAgo(createdAt?: string): {
  timeAgo: string;
  section: 'Today' | 'Yesterday' | 'Earlier';
} {
  if (!createdAt) {
    return { timeAgo: '', section: 'Earlier' };
  }

  const created = new Date(createdAt);
  if (Number.isNaN(created.getTime())) {
    return { timeAgo: '', section: 'Earlier' };
  }

  const now = new Date();
  const diffMs = Math.max(0, now.getTime() - created.getTime());
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMs / 3600000);
  const diffDays = Math.floor(diffMs / 86400000);

  let timeAgo: string;
  if (diffMins < 1) timeAgo = 'Just now';
  else if (diffMins < 60) timeAgo = `${diffMins}m ago`;
  else if (diffHours < 24) timeAgo = `${diffHours}h ago`;
  else if (diffDays < 7) timeAgo = `${diffDays}d ago`;
  else timeAgo = created.toLocaleDateString();

  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfYesterday = startOfToday - 86400000;
  const createdMs = created.getTime();

  let section: 'Today' | 'Yesterday' | 'Earlier' = 'Earlier';
  if (createdMs >= startOfToday) section = 'Today';
  else if (createdMs >= startOfYesterday) section = 'Yesterday';

  return { timeAgo, section };
}

function resolveTargetRoute(type: string, parsedData: Record<string, any> | null): string {
  if (parsedData?.route) return String(parsedData.route);
  const swapId = parsedData?.swapId ?? parsedData?.swapRequestId;
  if (swapId) return `/my-swaps?swapId=${String(swapId)}`;
  if (parsedData?.conversationId) return `/conversation?id=${String(parsedData.conversationId)}`;
  if (parsedData?.disputeId) return `/dispute-detail?id=${String(parsedData.disputeId)}`;
  if (parsedData?.itemId) return `/item-detail?id=${String(parsedData.itemId)}`;
  if (type.startsWith('swap_')) return '/my-swaps';
  if (type === 'new_message') return '/chat';
  if (type === 'review_received') return '/profile';
  return '/notifications';
}

export class NotificationsService {
  public static async getNotifications(): Promise<NotificationItem[]> {
    const data = await apiClient.get<any[]>('/notifications');
    if (!Array.isArray(data)) {
      return [];
    }

    return data.map((item: any) => {
      const parsedData = parseNotificationData(item.data);
      const { timeAgo, section } = formatSectionAndTimeAgo(item.createdAt);
      return {
        id: String(item.id),
        type: mapNotificationType(item.type),
        title: String(item.title || ''),
        message: String(item.message || ''),
        timeAgo,
        section,
        isRead: Boolean(item.isRead),
        targetRoute: resolveTargetRoute(String(item.type || ''), parsedData),
      };
    });
  }

  public static async markAsRead(id: string): Promise<void> {
    await apiClient.patch(`/notifications/${id}/read`);
  }

  public static async markAllAsRead(): Promise<void> {
    await apiClient.patch('/notifications/read-all');
  }

  public static async deleteNotification(id: string): Promise<void> {
    await apiClient.delete(`/notifications/${id}`);
  }
}
