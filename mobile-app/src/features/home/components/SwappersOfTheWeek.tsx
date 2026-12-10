import React from 'react';
import {
  Image,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Radius, Spacing, Typography } from '@/theme';
import { SwapperOfWeekItem } from '../types';
import { SectionHeader } from './SectionHeader';

interface SwappersOfTheWeekProps {
  items: SwapperOfWeekItem[];
  isLoading?: boolean;
  onSwapperPress: (item: SwapperOfWeekItem) => void;
}

const SwapperCardSkeleton: React.FC = () => (
  <View style={[styles.card, styles.skeletonCard]}>
    <View style={styles.skeletonBadge} />
    <View style={styles.topRow}>
      <View style={styles.skeletonAvatar} />
      <View style={styles.identityWrap}>
        <View style={styles.skeletonLineLg} />
        <View style={styles.skeletonLineSm} />
      </View>
    </View>
    <View style={styles.divider} />
    <View style={styles.statsRow}>
      <View style={styles.skeletonStat} />
      <View style={styles.skeletonStat} />
    </View>
  </View>
);

export const SwappersOfTheWeek: React.FC<SwappersOfTheWeekProps> = ({
  items,
  isLoading = false,
  onSwapperPress,
}) => {
  return (
    <View style={styles.container}>
      <SectionHeader title="Swappers of the Week" actionText="" />
      <Text style={styles.motivationText}>
        Complete more swaps, earn your place among this week&apos;s top swappers!
      </Text>

      {!isLoading && items.length === 0 ? (
        <View style={styles.emptyCard}>
          <View style={styles.emptyIconWrap}>
            <Ionicons name="trophy-outline" size={24} color={Colors.accent} />
          </View>
          <View style={styles.emptyTextWrap}>
            <Text style={styles.emptyTitle}>No Swappers Ranked Yet This Week</Text>
            <Text style={styles.emptySubtitle}>
              Be among the first to complete a swap this week and claim the Top Swapper badge.
            </Text>
          </View>
        </View>
      ) : (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.scrollContent}
        >
          {isLoading && items.length === 0
            ? [0, 1, 2].map((idx) => <SwapperCardSkeleton key={`swapper-skel-${idx}`} />)
            : items.slice(0, 4).map((item) => {
              const isFirst = item.rank === 1;
              return (
                <TouchableOpacity
                  key={item.id}
                  style={[styles.card, isFirst && styles.topCard]}
                  onPress={() => onSwapperPress(item)}
                  activeOpacity={0.82}
                  accessibilityRole="button"
                  accessibilityLabel={`${item.name}, ${item.badge}, ${item.swaps} swaps`}
                >
                  <View
                    style={[
                      styles.badgePill,
                      isFirst ? styles.topBadgePill : styles.regularBadgePill,
                    ]}
                  >
                    <Ionicons
                      name={isFirst ? 'trophy' : 'ribbon-outline'}
                      size={11}
                      color={isFirst ? Colors.accent : Colors.primary}
                    />
                    <Text
                      style={[
                        styles.badgeText,
                        isFirst ? styles.topBadgeText : styles.regularBadgeText,
                      ]}
                      numberOfLines={1}
                    >
                      {item.badge}
                    </Text>
                  </View>

                  <View style={styles.topRow}>
                    <Image source={item.avatar} style={styles.avatar} resizeMode="cover" />
                    <View style={styles.identityWrap}>
                      <Text style={styles.name} numberOfLines={1}>
                        {item.name}
                      </Text>
                      <Text style={styles.username} numberOfLines={1}>
                        {item.username}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.divider} />

                  <View style={styles.statsRow}>
                    <View>
                      <Text style={styles.statLabel}>COMPLETED</Text>
                      <Text style={styles.statValue}>
                        {item.swaps}{' '}
                        <Text style={styles.statUnit}>
                          {item.swaps === 1 ? 'swap' : 'swaps'}
                        </Text>
                      </Text>
                    </View>

                    <View style={styles.ratingWrap}>
                      <Text style={styles.statLabel}>RATING</Text>
                      <View style={styles.ratingValueRow}>
                        <Ionicons name="star" size={12} color={Colors.accent} />
                        <Text style={styles.statValue}>
                          {item.rating > 0 ? item.rating.toFixed(1) : 'New'}
                        </Text>
                      </View>
                    </View>
                  </View>
                </TouchableOpacity>
              );
            })}
        </ScrollView>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    marginTop: Spacing.lg,
    marginBottom: Spacing.md,
  },
  motivationText: {
    fontFamily: Typography.fontFamily.sans,
    fontSize: Typography.fontSize.xs,
    color: Colors.textSecondary,
    paddingHorizontal: Spacing.xl,
    marginTop: -Spacing.xs,
    marginBottom: Spacing.md,
    lineHeight: 17,
  },
  scrollContent: {
    paddingHorizontal: Spacing.xl,
    gap: Spacing.md,
    paddingBottom: Spacing.xs,
  },
  card: {
    width: 224,
    backgroundColor: Colors.card,
    borderRadius: Radius.xl,
    padding: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.borderLight,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  topCard: {
    borderColor: Colors.accent,
  },
  badgePill: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 3,
    borderRadius: Radius.full,
    marginBottom: Spacing.sm,
  },
  topBadgePill: {
    backgroundColor: Colors.accentLight,
  },
  regularBadgePill: {
    backgroundColor: Colors.primaryLight,
  },
  badgeText: {
    fontSize: 10,
    fontWeight: Typography.fontWeight.bold,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  topBadgeText: {
    color: '#8A6327',
  },
  regularBadgeText: {
    color: Colors.primary,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: Colors.cardSubtle,
  },
  identityWrap: {
    flex: 1,
  },
  name: {
    fontFamily: Typography.fontFamily.sans,
    fontSize: Typography.fontSize.sm,
    fontWeight: Typography.fontWeight.bold,
    color: Colors.text,
  },
  username: {
    fontFamily: Typography.fontFamily.sans,
    fontSize: Typography.fontSize.xs,
    color: Colors.textSecondary,
    marginTop: 1,
  },
  divider: {
    height: 1,
    backgroundColor: Colors.borderLight,
    marginVertical: Spacing.sm + 2,
  },
  statsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  statLabel: {
    fontSize: 9,
    fontWeight: Typography.fontWeight.bold,
    color: Colors.textMuted,
    letterSpacing: 0.6,
    marginBottom: 2,
  },
  statValue: {
    fontFamily: Typography.fontFamily.sans,
    fontSize: Typography.fontSize.sm,
    fontWeight: Typography.fontWeight.bold,
    color: Colors.text,
  },
  statUnit: {
    fontSize: Typography.fontSize.xs,
    fontWeight: Typography.fontWeight.regular,
    color: Colors.textSecondary,
  },
  ratingWrap: {
    alignItems: 'flex-end',
  },
  ratingValueRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  emptyCard: {
    marginHorizontal: Spacing.xl,
    backgroundColor: Colors.card,
    borderRadius: Radius.xl,
    padding: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.borderLight,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  emptyIconWrap: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: Colors.accentLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyTextWrap: {
    flex: 1,
  },
  emptyTitle: {
    fontFamily: Typography.fontFamily.sans,
    fontSize: Typography.fontSize.sm,
    fontWeight: Typography.fontWeight.bold,
    color: Colors.text,
  },
  emptySubtitle: {
    fontFamily: Typography.fontFamily.sans,
    fontSize: Typography.fontSize.xs,
    color: Colors.textSecondary,
    marginTop: 2,
    lineHeight: 17,
  },
  skeletonCard: {
    opacity: 0.7,
  },
  skeletonBadge: {
    width: 86,
    height: 18,
    borderRadius: Radius.full,
    backgroundColor: Colors.cardSubtle,
    marginBottom: Spacing.sm,
  },
  skeletonAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: Colors.cardSubtle,
  },
  skeletonLineLg: {
    height: 13,
    width: '80%',
    borderRadius: 6,
    backgroundColor: Colors.cardSubtle,
    marginBottom: 6,
  },
  skeletonLineSm: {
    height: 10,
    width: '55%',
    borderRadius: 5,
    backgroundColor: Colors.cardSubtle,
  },
  skeletonStat: {
    width: 58,
    height: 24,
    borderRadius: 6,
    backgroundColor: Colors.cardSubtle,
  },
});
