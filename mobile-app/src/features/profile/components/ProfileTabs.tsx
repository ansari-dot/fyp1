import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { ProfileTabType } from '../types/profile.types';
import { Colors } from '@/theme/colors';
import { Typography } from '@/theme/typography';
import { Spacing } from '@/theme/spacing';

interface ProfileTabsProps {
  activeTab: ProfileTabType;
  onTabChange: (tab: ProfileTabType) => void;
  reviewCount?: number;
}

export const ProfileTabs: React.FC<ProfileTabsProps> = ({
  activeTab,
  onTabChange,
  reviewCount = 0,
}) => {
  return (
    <View style={styles.container}>
      {/* My Items Tab */}
      <TouchableOpacity
        style={styles.tabButton}
        onPress={() => onTabChange('items')}
        activeOpacity={0.7}
        accessibilityRole="button"
        accessibilityState={{ selected: activeTab === 'items' }}
      >
        <Text
          style={[
            styles.tabText,
            activeTab === 'items' && styles.tabTextActive,
          ]}
        >
          My Items
        </Text>
        {activeTab === 'items' && <View style={styles.indicator} />}
      </TouchableOpacity>

      {/* Saved Tab */}
      <TouchableOpacity
        style={styles.tabButton}
        onPress={() => onTabChange('saved')}
        activeOpacity={0.7}
        accessibilityRole="button"
        accessibilityState={{ selected: activeTab === 'saved' }}
      >
        <Text
          style={[
            styles.tabText,
            activeTab === 'saved' && styles.tabTextActive,
          ]}
        >
          Saved
        </Text>
        {activeTab === 'saved' && <View style={styles.indicator} />}
      </TouchableOpacity>

      {/* Reviews Tab */}
      <TouchableOpacity
        style={styles.tabButton}
        onPress={() => onTabChange('reviews')}
        activeOpacity={0.7}
        accessibilityRole="button"
        accessibilityState={{ selected: activeTab === 'reviews' }}
      >
        <Text
          style={[
            styles.tabText,
            activeTab === 'reviews' && styles.tabTextActive,
          ]}
        >
          {reviewCount > 0 ? `Reviews (${reviewCount})` : 'Reviews'}
        </Text>
        {activeTab === 'reviews' && <View style={styles.indicator} />}
      </TouchableOpacity>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Colors.borderLight,
    marginTop: Spacing.sm,
    marginBottom: Spacing.md,
    paddingHorizontal: Spacing.xl,
  },
  tabButton: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: Spacing.md,
    position: 'relative',
  },
  tabText: {
    fontFamily: Typography.fontFamily.sans,
    fontSize: Typography.fontSize.base,
    fontWeight: Typography.fontWeight.medium,
    color: Colors.textMuted,
  },
  tabTextActive: {
    color: Colors.text,
    fontWeight: Typography.fontWeight.bold,
  },
  indicator: {
    position: 'absolute',
    bottom: -1,
    left: '20%',
    right: '20%',
    height: 2.5,
    backgroundColor: Colors.primary,
    borderRadius: 2,
  },
});
