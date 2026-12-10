import React from 'react';
import {
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Conversation } from '../types/messaging.types';
import { Colors } from '@/theme/colors';
import { Typography } from '@/theme/typography';
import { Spacing } from '@/theme/spacing';

interface ConversationItemProps {
  conversation: Conversation;
  onPress: (conversation: Conversation) => void;
}

export const ConversationItem: React.FC<ConversationItemProps> = ({
  conversation,
  onPress,
}) => {
  const { participant, lastMessage, lastMessageTime, unreadCount } = conversation;

  return (
    <Pressable
      style={({ pressed }) => [
        styles.container,
        pressed && styles.pressed,
      ]}
      onPress={() => onPress(conversation)}
      accessibilityRole="button"
      accessibilityLabel={`Conversation with ${participant.name}`}
    >
      {/* Avatar */}
      <View style={styles.avatarWrapper}>
        {participant.avatar ? (
          <Image source={participant.avatar} style={styles.avatar} resizeMode="cover" />
        ) : (
          <View style={styles.initialsAvatar}>
            <Text style={styles.initialsText}>
              {participant.name
                .split(' ')
                .map((n) => n[0])
                .join('')}
            </Text>
          </View>
        )}
        {participant.isOnline && <View style={styles.onlineDot} />}
      </View>

      {/* Middle: Name & Preview */}
      <View style={styles.content}>
        <View style={styles.topRow}>
          <Text style={styles.name} numberOfLines={1}>
            {participant.name}
          </Text>
          <Text style={styles.timeText}>{lastMessageTime}</Text>
        </View>

        <View style={styles.bottomRow}>
          <Text
            style={[styles.messagePreview, unreadCount > 0 && styles.messagePreviewUnread]}
            numberOfLines={1}
          >
            {lastMessage}
          </Text>

          {unreadCount > 0 && (
            <View style={styles.unreadBadge}>
              <Text style={styles.unreadCountText}>{unreadCount}</Text>
            </View>
          )}
        </View>
      </View>
    </Pressable>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.xl,
    paddingVertical: Spacing.md,
    backgroundColor: 'transparent',
  },
  pressed: {
    backgroundColor: 'rgba(0, 0, 0, 0.03)',
  },
  avatarWrapper: {
    position: 'relative',
    marginRight: Spacing.lg,
  },
  avatar: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: Colors.cardSubtle,
  },
  initialsAvatar: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: '#EAE6DE',
    alignItems: 'center',
    justifyContent: 'center',
  },
  initialsText: {
    fontFamily: Typography.fontFamily.sans,
    fontSize: Typography.fontSize.base,
    fontWeight: Typography.fontWeight.bold,
    color: Colors.text,
  },
  onlineDot: {
    position: 'absolute',
    bottom: 2,
    right: 2,
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: '#2E7D32',
    borderWidth: 2,
    borderColor: Colors.background,
  },
  content: {
    flex: 1,
    justifyContent: 'center',
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  name: {
    fontFamily: Typography.fontFamily.sans,
    fontSize: Typography.fontSize.base,
    fontWeight: Typography.fontWeight.bold,
    color: Colors.text,
    letterSpacing: -0.2,
  },
  timeText: {
    fontFamily: Typography.fontFamily.sans,
    fontSize: Typography.fontSize.xs,
    color: Colors.textMuted,
  },
  bottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  messagePreview: {
    flex: 1,
    fontFamily: Typography.fontFamily.sans,
    fontSize: Typography.fontSize.sm,
    color: Colors.textSecondary,
    marginRight: Spacing.sm,
  },
  messagePreviewUnread: {
    color: Colors.text,
    fontWeight: Typography.fontWeight.semiBold,
  },
  unreadBadge: {
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  unreadCountText: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.textLight,
  },
});
