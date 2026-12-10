import React from 'react';
import {
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Radius, Spacing } from '@/theme';
import { NearbySwapItem } from '../types';
import { NearbySwapCard } from './NearbySwapCard';
import { SectionHeader } from './SectionHeader';

interface NearbySwapsProps {
  items: NearbySwapItem[];
  radiusKm?: number;
  hasLocation?: boolean;
  onItemPress?: (item: NearbySwapItem) => void;
  onFavoritePress?: (item: NearbySwapItem) => void;
  onSeeAllPress?: () => void;
  onAddPress?: () => void;
  onSetLocationPress?: () => void;
}

export const NearbySwaps: React.FC<NearbySwapsProps> = ({
  items,
  radiusKm = 10,
  hasLocation = true,
  onItemPress,
  onFavoritePress,
  onSeeAllPress,
  onAddPress,
  onSetLocationPress,
}) => {
  return (
    <View style={styles.container}>
      <SectionHeader
        title="Nearby swaps"
        badgeText={hasLocation ? `Within ${radiusKm} km` : 'Set location'}
        actionText="See all →"
        onActionPress={onSeeAllPress}
      />

      {!hasLocation ? (
        <TouchableOpacity
          style={styles.emptyCard}
          onPress={onSetLocationPress}
          activeOpacity={0.8}
        >
          <Ionicons name="location-outline" size={20} color={Colors.primary} />
          <Text style={styles.emptyText}>
            Enable GPS or pick a city to discover nearby swaps
          </Text>
        </TouchableOpacity>
      ) : items.length === 0 ? (
        <TouchableOpacity
          style={styles.emptyCard}
          onPress={onSetLocationPress}
          activeOpacity={0.8}
        >
          <Ionicons name="radio-outline" size={20} color={Colors.primary} />
          <Text style={styles.emptyText}>
            No swaps within {radiusKm} km. Tap to expand radius or change city.
          </Text>
        </TouchableOpacity>
      ) : (
        <View style={styles.listWrapper}>
          <FlatList
            data={items}
            horizontal
            showsHorizontalScrollIndicator={false}
            keyExtractor={(item) => item.id}
            contentContainerStyle={styles.listContent}
            ItemSeparatorComponent={() => <View style={styles.separator} />}
            renderItem={({ item }) => (
              <NearbySwapCard
                item={item}
                onPress={onItemPress}
                onFavoritePress={onFavoritePress}
              />
            )}
          />
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    marginBottom: Spacing.xxxl,
  },
  listWrapper: {
    position: 'relative',
    justifyContent: 'center',
  },
  listContent: {
    paddingHorizontal: Spacing.xl,
  },
  separator: {
    width: Spacing.sm + 2,
  },
  fabButton: {
    position: 'absolute',
    right: Spacing.xl,
    width: 48,
    height: 48,
    borderRadius: Radius.full,
    backgroundColor: Colors.fabBg,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: Colors.primaryDark,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 5,
  },
  fabPressed: {
    opacity: 0.85,
    transform: [{ scale: 0.94 }],
  },
  emptyCard: {
    marginHorizontal: Spacing.xl,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    borderRadius: Radius.lg,
    backgroundColor: Colors.cardSubtle,
    borderWidth: 1,
    borderColor: Colors.border,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  emptyText: {
    flex: 1,
    fontSize: 13,
    color: Colors.textSecondary,
  },
});
