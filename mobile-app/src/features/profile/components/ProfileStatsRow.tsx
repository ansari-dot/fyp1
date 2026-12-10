import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { ProfileStats } from '../types/profile.types';
import { Colors } from '@/theme/colors';
import { Typography } from '@/theme/typography';
import { Spacing } from '@/theme/spacing';

interface ProfileStatsRowProps {
  stats: ProfileStats;
}

export const ProfileStatsRow: React.FC<ProfileStatsRowProps> = ({ stats }) => {
  return (
    <View style={styles.container}>
      {/* 1. Swaps */}
      <View style={styles.statColumn}>
        <Text style={styles.value}>{stats.swaps}</Text>
        <Text style={styles.label}>Swaps</Text>
      </View>

      <View style={styles.divider} />

      {/* 2. Listings */}
      <View style={styles.statColumn}>
        <Text style={styles.value}>{stats.listings}</Text>
        <Text style={styles.label}>Listings</Text>
      </View>

      <View style={styles.divider} />

      {/* 3. Location */}
      <View style={styles.statColumn}>
        <Text style={styles.value}>{stats.location}</Text>
        <Text style={styles.label}>Location</Text>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingHorizontal: Spacing.xl,
    paddingVertical: Spacing.md,
  },
  statColumn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  value: {
    fontFamily: Typography.fontFamily.sans,
    fontSize: Typography.fontSize.lg,
    fontWeight: Typography.fontWeight.bold,
    color: Colors.text,
    letterSpacing: -0.3,
    marginBottom: 2,
  },
  label: {
    fontFamily: Typography.fontFamily.sans,
    fontSize: Typography.fontSize.sm,
    color: Colors.textSecondary,
  },
  divider: {
    width: StyleSheet.hairlineWidth,
    height: 28,
    backgroundColor: Colors.border,
  },
});
