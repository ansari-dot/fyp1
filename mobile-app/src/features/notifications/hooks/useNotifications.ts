import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'expo-router';
import { useAuthStore } from '@/features/auth/store/auth.store';
import { NotificationItem } from '../types/notifications.types';
import { NotificationsService } from '../services/notifications.service';
import { socketService } from '../../../services/socket/socketService';

export const useNotifications = () => {
  const router = useRouter();
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const loadNotifications = useCallback(
    async (refresh = false) => {
      if (!isAuthenticated) {
        setNotifications([]);
        setError(null);
        setIsLoading(false);
        setIsRefreshing(false);
        return;
      }

      if (refresh) setIsRefreshing(true);
      else setIsLoading(true);
      setError(null);

      try {
        const data = await NotificationsService.getNotifications();
        setNotifications(data);
      } catch (err: any) {
        setError(err?.message || 'Unable to load notifications.');
      } finally {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    },
    [isAuthenticated]
  );

  useEffect(() => {
    loadNotifications();
  }, [loadNotifications]);

  useEffect(() => {
    if (!isAuthenticated) return;
    const handleLiveNotification = (payload: any) => {
      if (!payload) return;
      const item: NotificationItem = {
        id: String(payload.id ?? Date.now()),
        type: payload.type || 'system',
        title: payload.title || 'Notification',
        message: payload.message || '',
        isRead: false,
        createdAt: payload.createdAt || new Date().toISOString(),
        data: payload.data ?? null,
      };
      setNotifications((prev) => [item, ...prev.filter((n) => n.id !== item.id)]);
    };
    let activeSock: any = null;
    let mounted = true;
    socketService.connect().then((sock) => {
      if (!mounted || !sock) return;
      activeSock = sock;
      sock.on('notification', handleLiveNotification);
    });
    return () => {
      mounted = false;
      activeSock?.off('notification', handleLiveNotification);
    };
  }, [isAuthenticated]);

  const unreadCount = useMemo(() => {
    return notifications.filter((n) => !n.isRead).length;
  }, [notifications]);

  const handleBack = useCallback(() => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/profile');
    }
  }, [router]);

  const handleNotificationPress = useCallback(
    (notif: NotificationItem) => {
      setNotifications((prev) =>
        prev.map((n) => (n.id === notif.id ? { ...n, isRead: true } : n))
      );

      NotificationsService.markAsRead(notif.id).catch(() => {});

      if (notif.targetRoute) {
        router.push(notif.targetRoute as any);
      }
    },
    [router]
  );

  const handleMarkAllAsRead = useCallback(async () => {
    const previous = notifications;
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
    try {
      await NotificationsService.markAllAsRead();
    } catch (err: any) {
      setNotifications(previous);
      setError(err?.message || 'Unable to mark notifications as read.');
    }
  }, [notifications]);

  const handleDeleteNotification = useCallback(
    async (id: string) => {
      const previous = notifications;
      setNotifications((prev) => prev.filter((n) => n.id !== id));
      try {
        await NotificationsService.deleteNotification(id);
      } catch (err: any) {
        setNotifications(previous);
        setError(err?.message || 'Unable to delete notification.');
      }
    },
    [notifications]
  );

  return {
    notifications,
    unreadCount,
    isLoading,
    isRefreshing,
    error,
    refreshNotifications: () => loadNotifications(true),
    handleBack,
    handleNotificationPress,
    handleMarkAllAsRead,
    handleDeleteNotification,
  };
};
