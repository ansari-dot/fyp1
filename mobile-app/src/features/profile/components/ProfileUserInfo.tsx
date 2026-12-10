import React from 'react';
import { Image, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { UserProfileData } from '../types/profile.types';
import { Colors } from '@/theme/colors';
import { Typography } from '@/theme/typography';
import { Radius } from '@/theme/radius';
import { Spacing } from '@/theme/spacing';

interface ProfileUserInfoProps {
  user: UserProfileData;
  weeklyBadge?: string | null;
  onPressProfile?: () => void;
}

export const ProfileUserInfo: React.FC<ProfileUserInfoProps> = ({
  user,
  weeklyBadge,
  onPressProfile,
}) => {
  return (
    <View style={styles.container}>
      <TouchableOpacity
        style={styles.avatarWrapper}
        onPress={onPressProfile}
        activeOpacity={0.8}
        accessibilityRole="button"
        accessibilityLabel="Edit profile photo"
      >
        <Image source={user.avatar} style={styles.avatar} resizeMode="cover" />
      </TouchableOpacity>

      <TouchableOpacity
        style={styles.details}
        onPress={onPressProfile}
        activeOpacity={0.7}
        accessibilityRole="button"
        accessibilityLabel="View and edit profile details"
      >
        <Text style={styles.name} numberOfLines={1}>
          {user.name}
        </Text>
        <Text style={styles.username} numberOfLines={1}>
          {user.username}
        </Text>

        {(user.isVerified || weeklyBadge) && (
          <View style={styles.badgesRow}>
            {user.isVerified && (
              <View style={styles.verifiedBadge}>
                <Ionicons name="checkmark-circle" size={14} color={Colors.primary} />
                <Text style={styles.verifiedText}>Verified</Text>
              </View>
            )}
            {weeklyBadge && (
              <View style={styles.weeklyBadge}>
                <Ionicons name="trophy" size={13} color={Colors.accent} />
                <Text style={styles.weeklyBadgeText}>{weeklyBadge}</Text>
              </View>
            )}
          </View>
        )}
      </TouchableOpacity>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.xs,
    paddingBottom: Spacing.lg,
  },
  avatarWrapper: {
    width: 74,
    height: 74,
    borderRadius: 37,
    overflow: 'hidden',
    backgroundColor: Colors.cardSubtle,
    borderWidth: 1.5,
    borderColor: Colors.borderLight,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 6,
    elevation: 3,
  },
  avatar: {
    width: '100%',
    height: '100%',
  },
  details: {
    flex: 1,
    marginLeft: Spacing.lg,
    justifyContent: 'center',
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  chevron: {
    marginLeft: 4,
  },
  name: {
    fontFamily: Typography.fontFamily.sans,
    fontSize: Typography.fontSize.xl - 2,
    fontWeight: Typography.fontWeight.bold,
    color: Colors.text,
    letterSpacing: -0.3,
  },
  username: {
    fontFamily: Typography.fontFamily.sans,
    fontSize: Typography.fontSize.sm + 1,
    color: Colors.textSecondary,
    marginTop: 2,
    marginBottom: 6,
  },
  badgesRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
  },
  verifiedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    backgroundColor: '#E8EFE9', // Subtle forest green tint
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: Radius.full,
    gap: 4,
  },
  verifiedText: {
    fontFamily: Typography.fontFamily.sans,
    fontSize: Typography.fontSize.xs,
    fontWeight: Typography.fontWeight.semiBold,
    color: Colors.primary,
  },
  weeklyBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    backgroundColor: Colors.accentLight,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: Radius.full,
    gap: 4,
  },
  weeklyBadgeText: {
    fontFamily: Typography.fontFamily.sans,
    fontSize: Typography.fontSize.xs,
    fontWeight: Typography.fontWeight.semiBold,
    color: '#8A6327',
  },
});
