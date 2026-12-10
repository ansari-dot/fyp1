import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Message } from '../types/messaging.types';
import { Colors } from '@/theme/colors';
import { Typography } from '@/theme/typography';
import { Radius } from '@/theme/radius';
import { Spacing } from '@/theme/spacing';

interface MessageBubbleProps {
  message: Message;
}

export const MessageBubble: React.FC<MessageBubbleProps> = ({ message }) => {
  const isMine = message.isMine;

  return (
    <View style={[styles.container, isMine ? styles.containerMine : styles.containerOther]}>
      <View style={[styles.bubble, isMine ? styles.bubbleMine : styles.bubbleOther]}>
        <Text style={[styles.text, isMine ? styles.textMine : styles.textOther]}>
          {message.text}
        </Text>

        <View style={styles.footerRow}>
          <Text style={[styles.timestamp, isMine ? styles.timestampMine : styles.timestampOther]}>
            {message.timestamp}
          </Text>
          {isMine && (
            <Ionicons
              name="checkmark-done"
              size={13}
              color={message.isRead ? 'rgba(255, 255, 255, 0.9)' : 'rgba(255, 255, 255, 0.6)'}
              style={styles.checkIcon}
            />
          )}
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    marginVertical: 4,
    paddingHorizontal: Spacing.xl,
    flexDirection: 'row',
  },
  containerMine: {
    justifyContent: 'flex-end',
  },
  containerOther: {
    justifyContent: 'flex-start',
  },
  bubble: {
    maxWidth: '78%',
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md - 2,
    borderRadius: Radius.xl,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.03,
    shadowRadius: 2,
    elevation: 1,
  },
  bubbleMine: {
    backgroundColor: Colors.primary, // Muted earthy forest green #2D4A3E
    borderBottomRightRadius: Radius.xs,
  },
  bubbleOther: {
    backgroundColor: '#F2EFEB', // Light neutral grey
    borderTopLeftRadius: Radius.xs,
  },
  text: {
    fontFamily: Typography.fontFamily.sans,
    fontSize: Typography.fontSize.base,
    lineHeight: 21,
  },
  textMine: {
    color: Colors.textLight,
  },
  textOther: {
    color: Colors.text,
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    marginTop: 4,
    alignSelf: 'flex-end',
  },
  timestamp: {
    fontFamily: Typography.fontFamily.sans,
    fontSize: 10.5,
  },
  timestampMine: {
    color: 'rgba(255, 255, 255, 0.75)',
  },
  timestampOther: {
    color: Colors.textMuted,
  },
  checkIcon: {
    marginLeft: 3,
  },
});
