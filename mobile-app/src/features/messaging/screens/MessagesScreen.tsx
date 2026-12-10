import React from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { MessagesHeader } from '../components/MessagesHeader';
import { ConversationSearch } from '../components/ConversationSearch';
import { ConversationList } from '../components/ConversationList';
import { useConversations } from '../hooks/useConversations';
import { Colors } from '@/theme/colors';

export const MessagesScreen: React.FC = () => {
  const {
    conversations,
    searchQuery,
    setSearchQuery,
    handleSelectConversation,
  } = useConversations();

  return (
    <View style={styles.container}>
      <StatusBar style="dark" />
      <SafeAreaView edges={['top']} style={styles.safeArea}>
        {/* Header */}
        <MessagesHeader />

        {/* Search */}
        <ConversationSearch
          value={searchQuery}
          onChangeText={setSearchQuery}
        />

        {/* List */}
        <ConversationList
          conversations={conversations}
          onSelectConversation={handleSelectConversation}
        />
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
});
