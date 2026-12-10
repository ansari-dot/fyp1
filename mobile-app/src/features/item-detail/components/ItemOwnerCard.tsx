import React from 'react';
import { Image, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '@/theme/colors';
import { Typography } from '@/theme/typography';
import { Radius } from '@/theme/radius';
import { Spacing } from '@/theme/spacing';
import { ItemDetailOwner } from '../types/item-detail.types';

interface ItemOwnerCardProps {
  owner: ItemDetailOwner;
  onPressProfile?: () => void;
}

export const ItemOwnerCard: React.FC<ItemOwnerCardProps> = ({
  owner,
  onPressProfile,
}) => {
  const hasReviews = (owner.reviewCount ?? 0) > 0;
  const ratingText = hasReviews ? owner.rating.toFixed(1) : 'New';

  return (
    <TouchableOpacity
      onPress={onPressProfile}
      disabled={!onPressProfile}
      style={styles.container}
      activeOpacity={0.8}
      accessibilityRole="button"
      accessibilityLabel={`View ${owner.name}'s profile`}
    >
      <View style={styles.profileClickable}>
        {/* Avatar */}
        <Image source={owner.avatar} style={styles.avatar} resizeMode="cover" />

        {/* Name & Distance */}
        <View style={styles.info}>
          <Text style={styles.name} numberOfLines={1}>
            {owner.name}
          </Text>
          <View style={styles.distanceRow}>
            <Ionicons name="location-outline" size={13} color={Colors.textMuted} />
            <Text style={styles.distanceText} numberOfLines={1}>
              {owner.distance}
            </Text>
          </View>
        </View>
      </View>

      {/* Seller Rating & Profile Cue */}
      <View style={styles.rightCluster}>
        <View style={styles.ratingBadge}>
          <Ionicons name="star" size={13} color={Colors.accent} />
          <Text style={styles.ratingText}>{ratingText}</Text>
          {hasReviews && (
            <Text style={styles.reviewCountText}>({owner.reviewCount})</Text>
          )}
        </View>
        <Ionicons name="chevron-forward" size={16} color={Colors.textMuted} />
      </View>
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: Spacing.sm,
  },
  profileClickable: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#EAE6DE',
    marginRight: Spacing.md,
  },
  info: {
    flex: 1,
    justifyContent: 'center',
    marginRight: Spacing.sm,
  },
  name: {
    fontFamily: Typography.fontFamily.sans,
    fontSize: Typography.fontSize.base,
    fontWeight: Typography.fontWeight.bold,
    color: Colors.text,
  },
  distanceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    marginTop: 2,
  },
  distanceText: {
    fontFamily: Typography.fontFamily.sans,
    fontSize: Typography.fontSize.xs,
    color: Colors.textMuted,
  },
  rightCluster: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  ratingBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: Colors.accentLight,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radius.full,
  },
  ratingText: {
    fontFamily: Typography.fontFamily.sans,
    fontSize: Typography.fontSize.xs,
    fontWeight: Typography.fontWeight.bold,
    color: Colors.text,
  },
  reviewCountText: {
    fontFamily: Typography.fontFamily.sans,
    fontSize: Typography.fontSize.xs,
    color: Colors.textMuted,
  },
});
