import React, { useRef, useEffect } from 'react';
import {
  FlatList,
  StyleSheet,
  View,
} from 'react-native';
import { Message } from '../types/messaging.types';
import { MessageBubble } from './MessageBubble';
import { Spacing } from '@/theme/spacing';

interface ChatMessageListProps {
  messages: Message[];
}

export const ChatMessageList: React.FC<ChatMessageListProps> = ({ messages }) => {
  const flatListRef = useRef<FlatList>(null);

  useEffect(() => {
    // Scroll to latest message smoothly on new messages
    if (messages.length > 0) {
      setTimeout(() => {
        flatListRef.current?.scrollToEnd({ animated: true });
      }, 100);
    }
  }, [messages.length]);

  const renderItem = ({ item }: { item: Message }) => <MessageBubble message={item} />;

  return (
    <FlatList
      ref={flatListRef}
      data={messages}
      keyExtractor={(item) => item.id}
      renderItem={renderItem}
      contentContainerStyle={styles.listContent}
      showsVerticalScrollIndicator={false}
      onLayout={() => flatListRef.current?.scrollToEnd({ animated: false })}
    />
  );
};

const styles = StyleSheet.create({
  listContent: {
    paddingVertical: Spacing.md,
  },
});
