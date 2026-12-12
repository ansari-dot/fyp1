import React from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  View,
} from 'react-native';
import { appActionSheet, appDialog } from '@/components/OverlayProvider';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ChatHeader } from '../components/ChatHeader';
import { ChatMessageList } from '../components/ChatMessageList';
import { MessageComposer } from '../components/MessageComposer';
import { useMessages } from '../hooks/useMessages';
import { Colors } from '@/theme/colors';

export const ChatScreen: React.FC = () => {
  const router = useRouter();
  const params = useLocalSearchParams<{ id?: string }>();
  const conversationId = params.id || '';

  const {
    participant,
    swapInfo,
    isCompletingSwap,
    messages,
    inputText,
    setInputText,
    isPartnerTyping,
    handleBack,
    handleSendMessage,
    handleCompleteExchange,
    handleReportParticipant,
    handleBlockParticipant,
  } = useMessages(conversationId);

  const handleOpenProfile = () => {
    if (!participant.id) return;
    router.push({ pathname: '/user-profile', params: { id: participant.id } });
  };

  const handleAttach = () => {
    appDialog.info(
      'Attachments',
      'Photo evidence can be attached directly inside Swap Disputes or item listings.'
    );
  };

  const handleMenu = () => {
    appActionSheet.show({
      title: participant.name,
      subtitle: 'Conversation options',
      options: [
        ...(participant.id
          ? [
              {
                id: 'profile',
                label: 'View Profile',
                icon: 'person-outline' as const,
                onPress: handleOpenProfile,
              },
            ]
          : []),
        {
          id: 'propose',
          label: 'Propose Swap',
          icon: 'swap-horizontal-outline' as const,
          onPress: () => router.push('/browse'),
        },
        {
          id: 'dispute',
          label: 'Dispute Exchange',
          icon: 'shield-checkmark-outline' as const,
          onPress: () =>
            swapInfo?.swapId
              ? router.push({ pathname: '/create-dispute', params: { swapId: swapInfo.swapId } } as any)
              : router.push('/disputes'),
        },
        {
          id: 'report',
          label: 'Report User',
          icon: 'flag-outline' as const,
          onPress: handleReportParticipant,
        },
        {
          id: 'block',
          label: 'Block User',
          icon: 'ban-outline' as const,
          destructive: true,
          onPress: handleBlockParticipant,
        },
      ],
    });
  };

  return (
    <View style={styles.container}>
      <StatusBar style="dark" />
      <SafeAreaView edges={['top']} style={styles.safeArea}>
        {/* Header */}
        <ChatHeader
          participant={participant}
          isTyping={isPartnerTyping}
          swapStatus={swapInfo?.status}
          myConfirmed={swapInfo?.myConfirmed}
          isCompletingSwap={isCompletingSwap}
          onCompleteExchange={handleCompleteExchange}
          onBack={handleBack}
          onPressParticipant={handleOpenProfile}
          onOpenMenu={handleMenu}
        />

        {/* Conversation Message Area */}
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.keyboardContainer}
          keyboardVerticalOffset={Platform.OS === 'ios' ? 8 : 0}
        >
          <ChatMessageList messages={messages} />

          {/* Composer */}
          <MessageComposer
            value={inputText}
            onChangeText={setInputText}
            onSend={handleSendMessage}
            onAttach={handleAttach}
          />
        </KeyboardAvoidingView>
      </SafeAreaView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  safeArea: {
    flex: 1,
  },
  keyboardContainer: {
    flex: 1,
  },
});
