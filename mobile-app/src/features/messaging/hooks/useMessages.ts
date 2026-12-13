import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { appActionSheet, appDialog } from '@/components/OverlayProvider';
import { useRouter } from 'expo-router';
import { useAuthStore } from '@/features/auth/store/auth.store';
import { SwapsService } from '@/features/swaps/services/swaps.service';
import { apiClient } from '@/services/api/apiClient';
import { socketService } from '@/services/socket/socketService';
import { FALLBACK_AVATAR_IMAGE } from '@/services/api/itemMapper';
import { MessagingService } from '../services/messaging.service';
import { useMessagingStore } from '../store/messaging.store';
import { Message, Participant } from '../types/messaging.types';

export const useMessages = (conversationId: string) => {
  const router = useRouter();
  const authUserId = useAuthStore((state) => state.user?.id);
  const [inputText, setInputText] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [isPartnerTyping, setIsPartnerTyping] = useState(false);
  const [isCompletingSwap, setIsCompletingSwap] = useState(false);

  const lastTypingEmitRef = useRef<number>(0);
  const stopTypingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const remoteTypingClearTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const allConversations = useMessagingStore((state) => state.conversations);
  const allMessages = useMessagingStore((state) => state.messages);
  const isLoading = useMessagingStore((state) => state.isLoadingMessages);
  const error = useMessagingStore((state) => state.error);
  const loadConversations = useMessagingStore((state) => state.loadConversations);
  const loadMessages = useMessagingStore((state) => state.loadMessages);
  const setActiveConversation = useMessagingStore((state) => state.setActiveConversation);
  const sendMessageAction = useMessagingStore((state) => state.sendMessage);
  const receiveRealtimeMessage = useMessagingStore((state) => state.receiveRealtimeMessage);
  const markRemoteMessagesRead = useMessagingStore((state) => state.markRemoteMessagesRead);

  useEffect(() => {
    if (!conversationId) return;
    if (allConversations.length === 0) {
      void loadConversations();
    }
    setActiveConversation(conversationId);
    void loadMessages(conversationId);

    let active = true;
    let attachedSocket: any = null;

    const onIncoming = (payload: any) => {
      if (!active) return;
      if (String(payload?.conversationId) === String(conversationId)) {
        setIsPartnerTyping(false);
        receiveRealtimeMessage(payload);
        if (Number(payload?.senderId) !== Number(authUserId)) {
          socketService.emitMessageRead(conversationId, payload?.id);
        }
      }
    };

    const onReadReceipt = (payload: any) => {
      if (active && String(payload?.conversationId) === String(conversationId)) {
        markRemoteMessagesRead(conversationId);
      }
    };

    const onTyping = (payload: any) => {
      if (
        !active ||
        String(payload?.conversationId) !== String(conversationId) ||
        Number(payload?.userId) === Number(authUserId)
      ) {
        return;
      }
      setIsPartnerTyping(true);
      if (remoteTypingClearTimerRef.current) clearTimeout(remoteTypingClearTimerRef.current);
      remoteTypingClearTimerRef.current = setTimeout(() => {
        if (active) setIsPartnerTyping(false);
      }, 4000);
    };

    const onStopTyping = (payload: any) => {
      if (
        !active ||
        String(payload?.conversationId) !== String(conversationId) ||
        Number(payload?.userId) === Number(authUserId)
      ) {
        return;
      }
      setIsPartnerTyping(false);
    };

    const onReconnect = () => {
      if (!active) return;
      void socketService.joinRoom(conversationId);
      void loadMessages(conversationId);
      socketService.emitMessageRead(conversationId);
    };

    void socketService.connect().then((s) => {
      if (!s || !active) return;
      attachedSocket = s;
      void socketService.joinRoom(conversationId);
      s.off('receive-message', onIncoming);
      s.off('read-receipt', onReadReceipt);
      s.off('typing-indicator', onTyping);
      s.off('stop-typing-indicator', onStopTyping);
      s.off('connect', onReconnect);

      s.on('receive-message', onIncoming);
      s.on('read-receipt', onReadReceipt);
      s.on('typing-indicator', onTyping);
      s.on('stop-typing-indicator', onStopTyping);
      s.on('connect', onReconnect);
    });

    const appSub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active' && active) {
        void socketService.ensureConnected().then(() => {
          void socketService.joinRoom(conversationId);
        });
        void loadMessages(conversationId);
      }
    });

    return () => {
      active = false;
      appSub.remove();
      if (stopTypingTimerRef.current) clearTimeout(stopTypingTimerRef.current);
      if (remoteTypingClearTimerRef.current) clearTimeout(remoteTypingClearTimerRef.current);
      socketService.emitStopTyping(conversationId);
      setActiveConversation(null);
      attachedSocket?.off('receive-message', onIncoming);
      attachedSocket?.off('read-receipt', onReadReceipt);
      attachedSocket?.off('typing-indicator', onTyping);
      attachedSocket?.off('stop-typing-indicator', onStopTyping);
      attachedSocket?.off('connect', onReconnect);
      socketService.leaveRoom(conversationId);
    };
  }, [
    authUserId,
    conversationId,
    allConversations.length,
    loadConversations,
    loadMessages,
    setActiveConversation,
    receiveRealtimeMessage,
    markRemoteMessagesRead,
  ]);

  const conversation = useMemo(() => {
    return allConversations.find((c) => c.id === conversationId);
  }, [allConversations, conversationId]);

  const [isPartnerOnline, setIsPartnerOnline] = useState(false);

  const participant: Participant = useMemo(() => {
    if (conversation?.participant) {
      return {
        ...conversation.participant,
        isOnline: isPartnerOnline || conversation.participant.isOnline,
      };
    }
    return {
      id: '',
      name: 'Chat',
      username: '',
      avatar: FALLBACK_AVATAR_IMAGE,
      isOnline: isPartnerOnline,
    };
  }, [conversation, isPartnerOnline]);

  useEffect(() => {
    const partnerId = Number(conversation?.participant?.id);
    if (!Number.isInteger(partnerId) || partnerId <= 0) return;

    let active = true;
    let attachedSocket: any = null;

    const handlePresenceUpdate = (payload: any) => {
      if (!active || !payload) return;
      if (Number(payload.userId) === partnerId) {
        setIsPartnerOnline(Boolean(payload.online ?? payload.isOnline));
      }
    };

    void socketService.connect().then((socket) => {
      if (!active || !socket) return;
      attachedSocket = socket;
      socket.emit('presence:get', { userIds: [partnerId] }, (res: any) => {
        if (!active || !res?.ok || !res?.states) return;
        const st = Array.isArray(res.states)
          ? res.states.find((s: any) => Number(s.userId) === partnerId)
          : (res.states[partnerId] ?? res.states[String(partnerId)]);
        if (st) {
          setIsPartnerOnline(Boolean(st.online ?? st.isOnline));
        }
      });
      socket.on('presence:update', handlePresenceUpdate);
    });

    return () => {
      active = false;
      attachedSocket?.off?.('presence:update', handlePresenceUpdate);
    };
  }, [conversation?.participant?.id]);

  const messages: Message[] = useMemo(() => {
    return allMessages[conversationId] || [];
  }, [allMessages, conversationId]);

  const handleBack = useCallback(() => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/chat');
    }
  }, [router]);

  const handleInputChange = useCallback(
    (text: string) => {
      setInputText(text);
      if (!conversationId) return;

      if (text.trim().length > 0) {
        const now = Date.now();
        if (now - lastTypingEmitRef.current > 1500) {
          lastTypingEmitRef.current = now;
          socketService.emitTyping(conversationId);
        }
        if (stopTypingTimerRef.current) clearTimeout(stopTypingTimerRef.current);
        stopTypingTimerRef.current = setTimeout(() => {
          socketService.emitStopTyping(conversationId);
        }, 2200);
      } else {
        if (stopTypingTimerRef.current) clearTimeout(stopTypingTimerRef.current);
        socketService.emitStopTyping(conversationId);
      }
    },
    [conversationId]
  );

  const handleSendMessage = useCallback(async () => {
    const trimmed = inputText.trim();
    if (!trimmed || !conversationId || isSending) return;
    setIsSending(true);
    setInputText('');
    if (stopTypingTimerRef.current) clearTimeout(stopTypingTimerRef.current);
    socketService.emitStopTyping(conversationId);
    try {
      await sendMessageAction(conversationId, trimmed);
    } catch (err: any) {
      setInputText(trimmed);
      appDialog.error('Message Not Sent', err?.message || 'Unable to send message.');
    } finally {
      setIsSending(false);
    }
  }, [conversationId, inputText, isSending, sendMessageAction]);

  const handleBlockParticipant = useCallback(() => {
    if (!participant.id) return;
    appDialog.confirm({
      title: `Block ${participant.name}?`,
      message: 'You will no longer see their listings, swap requests, or receive messages from them.',
      confirmText: 'Block User',
      destructive: true,
      onConfirm: async () => {
        try {
          await MessagingService.blockUser(participant.id);
          socketService.leaveRoom(conversationId);
          await loadConversations();
          appDialog.success('User Blocked', `${participant.name} has been blocked.`, [
            { text: 'OK', onPress: () => router.replace('/chat') },
          ]);
        } catch (err: any) {
          appDialog.error('Block Failed', err?.message || 'Unable to block user.');
        }
      },
    });
  }, [conversationId, loadConversations, participant.id, participant.name, router]);

  const swapInfo = useMemo(() => {
    const sr = (conversation as any)?.swapRequest;
    if (!sr) return null;
    const isSender = String(sr.senderId) === String(authUserId);
    const myConfirmed = isSender ? Boolean(sr.senderConfirmedAt) : Boolean(sr.receiverConfirmedAt);
    const otherConfirmed = isSender ? Boolean(sr.receiverConfirmedAt) : Boolean(sr.senderConfirmedAt);
    return {
      swapId: String(sr.id),
      status: String(sr.status || ''),
      myConfirmed,
      otherConfirmed,
    };
  }, [authUserId, conversation]);

  useEffect(() => {
    const onSwapUpdated = (data: { swapId?: number; status?: string }) => {
      void loadConversations();
      if (data?.status === 'completed' && swapInfo?.swapId && String(data.swapId) === swapInfo.swapId) {
        appDialog.success('Exchange Completed', 'Both parties confirmed! Please leave a review.', [
          {
            text: 'Leave Review',
            onPress: () =>
              router.push({ pathname: '/my-swaps', params: { reviewSwapId: swapInfo.swapId } } as any),
          },
        ]);
      }
    };
    const socket = socketService.getSocket();
    socket?.on('swap-request-updated', onSwapUpdated);
    return () => {
      socket?.off('swap-request-updated', onSwapUpdated);
    };
  }, [loadConversations, router, swapInfo?.swapId]);

  const handleCompleteExchange = useCallback(async () => {
    if (!swapInfo?.swapId || isCompletingSwap) return;
    setIsCompletingSwap(true);
    try {
      const updated = await SwapsService.updateSwapStatus(swapInfo.swapId, 'completed');
      await loadConversations();
      if (updated?.status === 'completed') {
        appDialog.success('Exchange Completed', 'Both parties confirmed! Please leave a review.', [
          {
            text: 'Leave Review',
            onPress: () =>
              router.push({ pathname: '/my-swaps', params: { reviewSwapId: swapInfo.swapId } } as any),
          },
        ]);
      } else {
        appDialog.info(
          'Confirmation Recorded',
          `Waiting for ${participant.name} to confirm exchange completion.`
        );
      }
    } catch (err: any) {
      appDialog.error('Completion Failed', err?.message || 'Unable to confirm completion.');
    } finally {
      setIsCompletingSwap(false);
    }
  }, [isCompletingSwap, loadConversations, participant.name, router, swapInfo?.swapId]);

  const handleReportParticipant = useCallback(() => {
    if (!participant.id) return;
    const submitReport = async (reason: string) => {
      try {
        await apiClient.post('/reports', {
          reportedType: 'user',
          reportedId: Number(participant.id),
          reason,
        });
        appDialog.success('Report Submitted', 'Thank you for helping keep ReWearX safe.');
      } catch (err: any) {
        appDialog.error('Report Failed', err?.message || 'Unable to submit report.');
      }
    };
    appActionSheet.show({
      title: `Report ${participant.name}`,
      subtitle: 'Select a reason',
      options: [
        { id: 'harassment', label: 'Harassment or Abuse', icon: 'alert-circle-outline', onPress: () => void submitReport('harassment') },
        { id: 'scam', label: 'Scam or Fraud', icon: 'warning-outline', onPress: () => void submitReport('scam') },
        { id: 'spam', label: 'Spam', icon: 'mail-unread-outline', onPress: () => void submitReport('spam') },
        { id: 'inappropriate_content', label: 'Inappropriate Content', icon: 'eye-off-outline', onPress: () => void submitReport('inappropriate_content') },
        { id: 'other', label: 'Other', icon: 'ellipsis-horizontal-outline', onPress: () => void submitReport('other') },
      ],
    });
  }, [participant.id, participant.name]);

  return {
    conversation,
    participant,
    swapInfo,
    isCompletingSwap,
    messages,
    inputText,
    setInputText: handleInputChange,
    isPartnerTyping,
    isLoading,
    isSending,
    error,
    handleBack,
    handleSendMessage,
    handleCompleteExchange,
    handleReportParticipant,
    handleBlockParticipant,
  };
};
