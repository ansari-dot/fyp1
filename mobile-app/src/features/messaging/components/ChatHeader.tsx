import React from 'react';
import {
  Image,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Participant } from '../types/messaging.types';
import { Colors } from '@/theme/colors';
import { Typography } from '@/theme/typography';
import { Spacing } from '@/theme/spacing';

interface ChatHeaderProps {
  participant: Participant;
  isTyping?: boolean;
  onBack: () => void;
  onPressParticipant?: () => void;
  onOpenMenu?: () => void;
}

export const ChatHeader: React.FC<ChatHeaderProps> = ({
  participant,
  isTyping = false,
  onBack,
  onPressParticipant,
  onOpenMenu,
}) => {
  return (
    <View style={styles.container}>
      <View style={styles.left}>
        <TouchableOpacity
          onPress={onBack}
          style={styles.backButton}
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
          accessibilityRole="button"
          accessibilityLabel="Go back"
        >
          <Ionicons name="arrow-back" size={24} color={Colors.text} />
        </TouchableOpacity>

        {/* Participant Avatar & Name */}
        <TouchableOpacity
          style={styles.profileTap}
          onPress={onPressParticipant}
          disabled={!onPressParticipant || !participant.id}
          activeOpacity={0.75}
          accessibilityRole="button"
          accessibilityLabel={`View ${participant.name}'s profile`}
        >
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

          {/* Participant Name & Presence / Typing */}
          <View style={styles.info}>
            <Text style={styles.name} numberOfLines={1}>
              {participant.name}
            </Text>
            <Text style={[styles.status, isTyping && styles.typingStatus]}>
              {isTyping ? 'Typing...' : participant.isOnline ? 'Online' : participant.lastSeen || 'Offline'}
            </Text>
          </View>
        </TouchableOpacity>
      </View>

      <TouchableOpacity
        onPress={onOpenMenu}
        style={styles.menuButton}
        hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
        accessibilityRole="button"
        accessibilityLabel="Chat options"
      >
        <Ionicons name="ellipsis-vertical" size={20} color={Colors.text} />
      </TouchableOpacity>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.sm,
    paddingBottom: Spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Colors.borderLight,
    backgroundColor: Colors.background,
  },
  left: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  profileTap: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  backButton: {
    marginRight: Spacing.sm,
    padding: Spacing.xs,
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    marginRight: Spacing.md,
    backgroundColor: Colors.cardSubtle,
  },
  initialsAvatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#EAE6DE',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: Spacing.md,
  },
  initialsText: {
    fontFamily: Typography.fontFamily.sans,
    fontSize: Typography.fontSize.sm,
    fontWeight: Typography.fontWeight.bold,
    color: Colors.text,
  },
  info: {
    justifyContent: 'center',
  },
  name: {
    fontFamily: Typography.fontFamily.sans,
    fontSize: Typography.fontSize.base,
    fontWeight: Typography.fontWeight.bold,
    color: Colors.text,
  },
  status: {
    fontFamily: Typography.fontFamily.sans,
    fontSize: Typography.fontSize.xs,
    color: '#2D4A3E',
    marginTop: 1,
  },
  typingStatus: {
    color: Colors.primary,
    fontWeight: Typography.fontWeight.semiBold,
  },
  menuButton: {
    padding: Spacing.xs,
  },
});
