import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '@/theme/colors';
import { Typography } from '@/theme/typography';
import { Radius } from '@/theme/radius';
import { Spacing } from '@/theme/spacing';

interface EmptyDiscoverStateProps {
  onResetFilters: () => void;
  activeRadiusKm?: number | null;
  onIncreaseRadius?: (nextRadiusKm: number) => void;
  onChangeLocation?: () => void;
}

export const EmptyDiscoverState: React.FC<EmptyDiscoverStateProps> = ({
  onResetFilters,
  activeRadiusKm,
  onIncreaseRadius,
  onChangeLocation,
}) => {
  const nextRadius =
    typeof activeRadiusKm === 'number'
      ? activeRadiusKm < 20
        ? 20
        : activeRadiusKm < 50
          ? 50
          : activeRadiusKm < 100
            ? 100
            : null
      : null;

  return (
    <View style={styles.container}>
      <View style={styles.iconCircle}>
        <Ionicons name="search-outline" size={36} color={Colors.textSecondary} />
      </View>
      <Text style={styles.title}>
        {activeRadiusKm ? `No swaps within ${activeRadiusKm} km` : 'No items found'}
      </Text>
      <Text style={styles.subtitle}>
        {activeRadiusKm
          ? 'Try expanding your search radius or switching to another city to see more items.'
          : "We couldn't find any swaps matching your current filters. Try relaxing your search criteria."}
      </Text>
      <View style={styles.buttonGroup}>
        {nextRadius !== null && onIncreaseRadius && (
          <TouchableOpacity
            style={styles.resetButton}
            onPress={() => onIncreaseRadius(nextRadius)}
            activeOpacity={0.8}
          >
            <Text style={styles.resetButtonText}>Increase to {nextRadius} km</Text>
          </TouchableOpacity>
        )}
        {onChangeLocation && (
          <TouchableOpacity
            style={styles.secondaryButton}
            onPress={onChangeLocation}
            activeOpacity={0.8}
          >
            <Text style={styles.secondaryButtonText}>Change Location</Text>
          </TouchableOpacity>
        )}
        <TouchableOpacity
          style={nextRadius !== null ? styles.secondaryButton : styles.resetButton}
          onPress={onResetFilters}
          activeOpacity={0.8}
        >
          <Text style={nextRadius !== null ? styles.secondaryButtonText : styles.resetButtonText}>
            Reset Filters
          </Text>
        </TouchableOpacity>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.xxxl,
    paddingVertical: Spacing.huge,
  },
  iconCircle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: Colors.cardSubtle,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.lg,
    borderWidth: 1,
    borderColor: Colors.borderLight,
  },
  title: {
    fontFamily: Typography.fontFamily.brand,
    fontSize: Typography.fontSize.lg,
    fontWeight: Typography.fontWeight.bold,
    color: Colors.text,
    marginBottom: Spacing.xs,
    textAlign: 'center',
  },
  subtitle: {
    fontFamily: Typography.fontFamily.sans,
    fontSize: Typography.fontSize.sm,
    color: Colors.textSecondary,
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: Spacing.xl,
  },
  resetButton: {
    backgroundColor: Colors.primary,
    paddingHorizontal: Spacing.xl,
    paddingVertical: Spacing.md,
    borderRadius: Radius.full,
  },
  resetButtonText: {
    fontFamily: Typography.fontFamily.sans,
    fontSize: Typography.fontSize.sm,
    fontWeight: Typography.fontWeight.semiBold,
    color: Colors.textLight,
  },
  buttonGroup: {
    width: '100%',
    gap: Spacing.sm,
    alignItems: 'center',
  },
  secondaryButton: {
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.cardSubtle,
    paddingHorizontal: Spacing.xl,
    paddingVertical: Spacing.md,
    borderRadius: Radius.full,
  },
  secondaryButtonText: {
    fontFamily: Typography.fontFamily.sans,
    fontSize: Typography.fontSize.sm,
    fontWeight: Typography.fontWeight.semiBold,
    color: Colors.primary,
  },
});
