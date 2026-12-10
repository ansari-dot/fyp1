import { useEffect, useMemo } from 'react';
import { AppState } from 'react-native';
import { useRouter } from 'expo-router';
import { useAuthStore } from '@/features/auth/store/auth.store';
import { socketService } from '@/services/socket/socketService';
import { useMessagingStore } from '../store/messaging.store';
import { Conversation } from '../types/messaging.types';

export const useConversations = () => {
  const router = useRouter();
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const conversations = useMessagingStore((state) => state.conversations);
  const searchQuery = useMessagingStore((state) => state.searchQuery);
  const isLoading = useMessagingStore((state) => state.isLoadingConversations);
  const error = useMessagingStore((state) => state.error);
  const setSearchQuery = useMessagingStore((state) => state.setSearchQuery);
  const setActiveConversation = useMessagingStore((state) => state.setActiveConversation);
  const loadConversations = useMessagingStore((state) => state.loadConversations);
  const receiveRealtimeMessage = useMessagingStore((state) => state.receiveRealtimeMessage);

  useEffect(() => {
    if (!isAuthenticated) return;
    void loadConversations();

    let active = true;
    let attachedSocket: any = null;

    const onIncoming = (payload: any) => {
      if (active) receiveRealtimeMessage(payload);
    };

    const onReconnect = () => {
      if (active) void loadConversations();
    };

    void socketService.connect().then((s) => {
      if (!s || !active) return;
      attachedSocket = s;
      s.off('receive-message', onIncoming);
      s.off('connect', onReconnect);
      s.on('receive-message', onIncoming);
      s.on('connect', onReconnect);
    });

    const appSub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active' && active) {
        void socketService.ensureConnected();
        void loadConversations();
      }
    });

    return () => {
      active = false;
      appSub.remove();
      attachedSocket?.off('receive-message', onIncoming);
      attachedSocket?.off('connect', onReconnect);
    };
  }, [isAuthenticated, loadConversations, receiveRealtimeMessage]);

  const filteredConversations = useMemo(() => {
    if (!searchQuery.trim()) return conversations;
    const q = searchQuery.toLowerCase();
    return conversations.filter(
      (c) =>
        c.participant.name.toLowerCase().includes(q) ||
        c.lastMessage.toLowerCase().includes(q)
    );
  }, [conversations, searchQuery]);

  const totalUnreadCount = useMemo(() => {
    return conversations.reduce((acc, c) => acc + c.unreadCount, 0);
  }, [conversations]);

  const handleSelectConversation = (conversation: Conversation) => {
    setActiveConversation(conversation.id);
    router.push({
      pathname: '/conversation',
      params: { id: conversation.id },
    });
  };

  return {
    conversations: filteredConversations,
    searchQuery,
    setSearchQuery,
    totalUnreadCount,
    isLoading,
    error,
    refreshConversations: loadConversations,
    handleSelectConversation,
  };
};
