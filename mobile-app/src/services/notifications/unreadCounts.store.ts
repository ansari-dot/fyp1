import { create } from 'zustand';
import { apiClient } from '@/services/api/apiClient';
import { socketService } from '@/services/socket/socketService';

interface UnreadCountsState {
  unreadNotifications: number;
  unreadMessages: number;
  isListening: boolean;
  refreshCounts: () => Promise<void>;
  startListening: () => void;
  setUnreadNotifications: (count: number) => void;
  setUnreadMessages: (count: number) => void;
  decrementNotifications: (by?: number) => void;
  clearNotifications: () => void;
  decrementMessages: (by?: number) => void;
}

export const useUnreadCountsStore = create<UnreadCountsState>((set, get) => ({
  unreadNotifications: 0,
  unreadMessages: 0,
  isListening: false,

  refreshCounts: async () => {
    try {
      const [notifRes, convRes] = await Promise.all([
        apiClient
          .get<{ unreadCount?: number; count?: number }>('/notifications/unread-count')
          .catch(() => null),
        apiClient.get<any[]>('/messages/conversations').catch(() => null),
      ]);

      const notifCount = Number(
        (notifRes as any)?.unreadCount ?? (notifRes as any)?.count ?? get().unreadNotifications
      );
      const msgCount = Array.isArray(convRes)
        ? convRes.reduce((sum, c) => sum + Number(c?.unreadCount ?? 0), 0)
        : get().unreadMessages;

      set({
        unreadNotifications: Number.isFinite(notifCount) ? Math.max(0, notifCount) : 0,
        unreadMessages: Number.isFinite(msgCount) ? Math.max(0, msgCount) : 0,
      });
    } catch {
      // Keep existing counts on transient network failure
    }
  },

  startListening: () => {
    if (get().isListening) return;
    set({ isListening: true });

    void socketService.connect().then((socket) => {
      if (!socket) return;

      socket.on('notification:new', () => {
        set((s) => ({ unreadNotifications: s.unreadNotifications + 1 }));
      });

      socket.on('message:new', () => {
        set((s) => ({ unreadMessages: s.unreadMessages + 1 }));
      });

      socket.on('message:read', () => {
        void get().refreshCounts();
      });
    });
  },

  setUnreadNotifications: (count) => set({ unreadNotifications: Math.max(0, count) }),
  setUnreadMessages: (count) => set({ unreadMessages: Math.max(0, count) }),
  decrementNotifications: (by = 1) =>
    set((s) => ({ unreadNotifications: Math.max(0, s.unreadNotifications - by) })),
  clearNotifications: () => set({ unreadNotifications: 0 }),
  decrementMessages: (by = 1) =>
    set((s) => ({ unreadMessages: Math.max(0, s.unreadMessages - by) })),
}));
