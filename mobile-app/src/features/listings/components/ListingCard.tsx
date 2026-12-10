import React from 'react';
import {
  Dimensions,
  Image,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { ListingItem } from '../types/listings.types';
import { Colors } from '@/theme/colors';
import { Typography } from '@/theme/typography';
import { Radius } from '@/theme/radius';
import { Spacing } from '@/theme/spacing';

const { width: SCREEN_WIDTH } = Dimensions.get('window');
const CARD_GAP = 12;
const PADDING = Spacing.xl * 2;
const CARD_WIDTH = (SCREEN_WIDTH - PADDING - CARD_GAP) / 2;

interface ListingCardProps {
  item: ListingItem;
  onOpenMenu: (item: ListingItem) => void;
}

export const ListingCard: React.FC<ListingCardProps> = ({ item, onOpenMenu }) => {
  const getStatusBadge = () => {
    switch (item.status) {
      case 'available':
        return { label: 'Active', bg: '#E8EFE9', text: Colors.primary };
      case 'pending':
        return { label: 'Pending', bg: '#FDF6E9', text: '#B88232' };
      case 'swapped':
        return { label: 'Swapped', bg: '#F4F1EA', text: Colors.textMuted };
    }
  };

  const badge = getStatusBadge();

  return (
    <TouchableOpacity
      style={styles.card}
      onPress={() => onOpenMenu(item)}
      activeOpacity={0.88}
      accessibilityRole="button"
      accessibilityLabel={`${item.title}, ${item.size}, ${item.condition}`}
    >
      {/* Product Image */}
      <View style={styles.imageContainer}>
        <Image source={item.image} style={styles.image} resizeMode="cover" />

        {/* Status Badge */}
        <View style={[styles.badge, { backgroundColor: badge.bg }]}>
          <Text style={[styles.badgeText, { color: badge.text }]}>
            {badge.label}
          </Text>
        </View>

        {/* Action Menu Trigger */}
        <TouchableOpacity
          style={styles.menuTrigger}
          onPress={() => onOpenMenu(item)}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          accessibilityRole="button"
          accessibilityLabel="Open options menu"
        >
          <Ionicons name="ellipsis-horizontal" size={16} color={Colors.text} />
        </TouchableOpacity>
      </View>

      {/* Info Section */}
      <View style={styles.info}>
        <Text style={styles.title} numberOfLines={1}>
          {item.title}
        </Text>
        <Text style={styles.subtitle} numberOfLines={1}>
          {item.size} • {item.condition}
        </Text>

        <View style={styles.metaDivider} />

        <View style={styles.metaRow}>
          <View style={styles.swapMeta}>
            <Ionicons name="repeat" size={13} color={Colors.primary} style={{ marginRight: 3 }} />
            <Text style={styles.swapsText}>{item.swapsCount} swaps</Text>
          </View>
          <View style={styles.viewMeta}>
            <Ionicons name="eye-outline" size={12} color={Colors.textMuted} style={{ marginRight: 3 }} />
            <Text style={styles.viewsText}>{item.viewCount}</Text>
          </View>
        </View>
      </View>
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  card: {
    width: CARD_WIDTH,
    backgroundColor: Colors.card,
    borderRadius: Radius.xl,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: Colors.borderLight,
    marginBottom: CARD_GAP,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 2,
  },
  imageContainer: {
    width: '100%',
    height: 162,
    backgroundColor: Colors.cardSubtle,
    position: 'relative',
    overflow: 'hidden',
  },
  image: {
    width: '100%',
    height: '100%',
  },
  badge: {
    position: 'absolute',
    top: 8,
    left: 8,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: Radius.full,
  },
  badgeText: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
  menuTrigger: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: 'rgba(255, 255, 255, 0.9)',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 2,
  },
  info: {
    padding: Spacing.md,
  },
  title: {
    fontFamily: Typography.fontFamily.brand,
    fontSize: Typography.fontSize.sm + 1,
    fontWeight: Typography.fontWeight.bold,
    color: Colors.text,
    marginBottom: 2,
  },
  subtitle: {
    fontFamily: Typography.fontFamily.sans,
    fontSize: Typography.fontSize.xs,
    color: Colors.textSecondary,
    marginBottom: Spacing.sm,
  },
  metaDivider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: Colors.borderLight,
    marginBottom: Spacing.xs + 2,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  swapMeta: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  viewMeta: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  swapsText: {
    fontSize: Typography.fontSize.xs - 1,
    fontWeight: Typography.fontWeight.semiBold,
    color: Colors.primary,
  },
  viewsText: {
    fontSize: Typography.fontSize.xs - 1,
    color: Colors.textMuted,
  },
});
