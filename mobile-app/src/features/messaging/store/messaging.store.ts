import { create } from 'zustand';
import { useAuthStore } from '@/features/auth/store/auth.store';
import { registerSessionResetListener } from '@/features/auth/store/authEvents';
import { MessagingService, mapRawMessage } from '../services/messaging.service';
import { Conversation, Message } from '../types/messaging.types';

interface MessagingState {
  conversations: Conversation[];
  messages: Record<string, Message[]>;
  searchQuery: string;
  activeConversationId: string | null;
  isLoadingConversations: boolean;
  isLoadingMessages: boolean;
  error: string | null;

  setSearchQuery: (query: string) => void;
  setActiveConversation: (id: string | null) => void;
  loadConversations: () => Promise<void>;
  loadMessages: (conversationId: string) => Promise<void>;
  markConversationAsRead: (conversationId: string) => Promise<void>;
  sendMessage: (conversationId: string, text: string, attachmentUrl?: string) => Promise<void>;
  receiveRealtimeMessage: (rawPayload: any) => void;
  markRemoteMessagesRead: (conversationId: string) => void;
  reset: () => void;
}

export const useMessagingStore = create<MessagingState>((set, get) => ({
  conversations: [],
  messages: {},
  searchQuery: '',
  activeConversationId: null,
  isLoadingConversations: false,
  isLoadingMessages: false,
  error: null,

  setSearchQuery: (searchQuery) => set({ searchQuery }),

  setActiveConversation: (id) => {
    set({ activeConversationId: id });
    if (id) {
      void get().markConversationAsRead(id);
    }
  },

  loadConversations: async () => {
    const myUserId = useAuthStore.getState().user?.id;
    if (!myUserId) return;

    set({ isLoadingConversations: true, error: null });
    try {
      const list = await MessagingService.getConversations(myUserId);
      set({ conversations: list });
    } catch (err: any) {
      set({ error: err?.message || 'Unable to load conversations.' });
    } finally {
      set({ isLoadingConversations: false });
    }
  },

  loadMessages: async (conversationId) => {
    const myUserId = useAuthStore.getState().user?.id;
    if (!myUserId || !conversationId) return;

    set({ isLoadingMessages: true, error: null });
    try {
      const msgs = await MessagingService.getMessages(conversationId, myUserId);
      set((state) => ({
        messages: {
          ...state.messages,
          [conversationId]: msgs,
        },
      }));
    } catch (err: any) {
      set({ error: err?.message || 'Unable to load messages.' });
    } finally {
      set({ isLoadingMessages: false });
    }
  },

  markConversationAsRead: async (conversationId) => {
    set((state) => ({
      conversations: state.conversations.map((c) =>
        c.id === conversationId ? { ...c, unreadCount: 0 } : c
      ),
      messages: {
        ...state.messages,
        [conversationId]: (state.messages[conversationId] || []).map((m) => ({
          ...m,
          isRead: true,
        })),
      },
    }));

    try {
      await MessagingService.markConversationRead(conversationId);
    } catch {
      // ignore offline read receipt errors
    }
  },

  sendMessage: async (conversationId, text, attachmentUrl) => {
    const myUserId = useAuthStore.getState().user?.id;
    const trimmed = text.trim();
    if (!myUserId || !trimmed) return;

    const saved = await MessagingService.sendMessage(
      conversationId,
      myUserId,
      trimmed,
      attachmentUrl
    );

    set((state) => {
      const current = state.messages[conversationId] || [];
      const exists = current.some((m) => m.id === saved.id);
      const updatedMessages = exists ? current : [...current, saved];

      const updatedConversations = state.conversations.map((c) =>
        c.id === conversationId
          ? {
              ...c,
              lastMessage: saved.text,
              lastMessageTime: saved.timestamp,
              lastMessageTimestamp: saved.createdAt,
            }
          : c
      );

      return {
        messages: {
          ...state.messages,
          [conversationId]: updatedMessages,
        },
        conversations: updatedConversations,
      };
    });
  },

  receiveRealtimeMessage: (rawPayload) => {
    const myUserId = useAuthStore.getState().user?.id;
    if (!myUserId || !rawPayload?.conversationId) return;

    const convId = String(rawPayload.conversationId);
    const mapped = mapRawMessage(rawPayload, myUserId, convId);

    set((state) => {
      const current = state.messages[convId] || [];
      const exists = current.some((m) => m.id === mapped.id);
      const updatedMessages = exists ? current : [...current, mapped];

      const isActive = state.activeConversationId === convId;
      const updatedConversations = state.conversations.map((c) =>
        c.id === convId
          ? {
              ...c,
              lastMessage: mapped.text,
              lastMessageTime: mapped.timestamp,
              lastMessageTimestamp: mapped.createdAt,
              unreadCount: isActive || mapped.isMine ? 0 : c.unreadCount + 1,
            }
          : c
      );

      return {
        messages: {
          ...state.messages,
          [convId]: updatedMessages,
        },
        conversations: updatedConversations,
      };
    });
  },

  markRemoteMessagesRead: (conversationId) => {
    set((state) => ({
      messages: {
        ...state.messages,
        [conversationId]: (state.messages[conversationId] || []).map((m) =>
          m.isMine ? { ...m, isRead: true } : m
        ),
      },
    }));
  },

  reset: () =>
    set({
      conversations: [],
      messages: {},
      searchQuery: '',
      activeConversationId: null,
      isLoadingConversations: false,
      isLoadingMessages: false,
      error: null,
    }),
}));

registerSessionResetListener(() => {
  useMessagingStore.getState().reset();
});
