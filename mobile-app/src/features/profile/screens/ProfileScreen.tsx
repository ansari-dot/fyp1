import React from 'react';
import {
  ActivityIndicator,
  FlatList,
  RefreshControl,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { ReviewCard } from '@/components/ReviewCard';
import { StarRating } from '@/components/StarRating';
import { ProfileHeader } from '../components/ProfileHeader';
import { ProfileUserInfo } from '../components/ProfileUserInfo';
import { ProfileStatsRow } from '../components/ProfileStatsRow';
import { ProfileTabs } from '../components/ProfileTabs';
import { ProfileItemCard } from '../components/ProfileItemCard';
import { useProfile } from '../hooks/useProfile';
import { ProfileItem, ProfileReview } from '../types/profile.types';
import { Colors } from '@/theme/colors';
import { Radius } from '@/theme/radius';
import { Spacing } from '@/theme/spacing';
import { Typography } from '@/theme/typography';

export const ProfileScreen: React.FC = () => {
  const {
    user,
    activeTab,
    setActiveTab,
    items,
    reviews,
    avgRating,
    totalReviews,
    weeklyBadge,
    isLoadingReviewsMore,
    reviewsError,
    loadMoreReviews,
    isLoading,
    isRefreshing,
    refreshData,
    handleSettingsPress,
    handleProfileDetailPress,
    handleItemPress,
  } = useProfile();

  const renderHeader = () => (
    <View>
      <ProfileHeader onSettingsPress={handleSettingsPress} />

      <ProfileUserInfo
        user={user}
        weeklyBadge={weeklyBadge}
        onPressProfile={handleProfileDetailPress}
      />

      <ProfileStatsRow stats={user.stats} />

      <ProfileTabs
        activeTab={activeTab}
        onTabChange={setActiveTab}
        reviewCount={totalReviews}
      />

      {activeTab === 'reviews' && (
        <View style={styles.ratingSummaryCard}>
          <View style={styles.ratingScoreWrap}>
            <Text style={styles.ratingBig}>
              {avgRating !== null ? avgRating.toFixed(1) : 'New'}
            </Text>
            <View>
              <StarRating value={avgRating ?? 0} readOnly size={15} />
              <Text style={styles.ratingCountText}>
                {totalReviews} {totalReviews === 1 ? 'review' : 'reviews'}
              </Text>
            </View>
          </View>
        </View>
      )}
    </View>
  );

  const renderItem = ({ item }: { item: ProfileItem }) => (
    <ProfileItemCard item={item} onPress={handleItemPress} />
  );

  const renderReview = ({ item }: { item: ProfileReview }) => (
    <ReviewCard review={item} />
  );

  return (
    <View style={styles.container}>
      <StatusBar style="dark" />
      <SafeAreaView edges={['top']} style={styles.safeArea}>
        {activeTab === 'reviews' ? (
          <FlatList
            key="profile-reviews"
            data={reviews}
            keyExtractor={(item) => item.id}
            renderItem={renderReview}
            ListHeaderComponent={renderHeader()}
            contentContainerStyle={styles.listContent}
            showsVerticalScrollIndicator={false}
            onEndReached={() => void loadMoreReviews()}
            onEndReachedThreshold={0.4}
            ListFooterComponent={
              isLoadingReviewsMore ? (
                <View style={styles.footerLoader}>
                  <ActivityIndicator size="small" color={Colors.primary} />
                </View>
              ) : undefined
            }
            ListEmptyComponent={
              isLoading ? (
                <View style={styles.footerLoader}>
                  <ActivityIndicator size="large" color={Colors.primary} />
                </View>
              ) : reviewsError ? (
                <TouchableOpacity style={styles.emptyCard} onPress={refreshData} activeOpacity={0.8}>
                  <Ionicons name="alert-circle-outline" size={28} color="#B91C1C" />
                  <Text style={styles.emptyTitle}>Could not load reviews</Text>
                  <Text style={styles.emptySubtitle}>{reviewsError} Tap to retry.</Text>
                </TouchableOpacity>
              ) : (
                <View style={styles.emptyCard}>
                  <View style={styles.emptyIconCircle}>
                    <Ionicons name="star-outline" size={28} color={Colors.primary} />
                  </View>
                  <Text style={styles.emptyTitle}>No reviews yet</Text>
                  <Text style={styles.emptySubtitle}>
                    Complete swaps with other members to earn ratings and reviews.
                  </Text>
                </View>
              )
            }
            refreshControl={
              <RefreshControl
                refreshing={isRefreshing}
                onRefresh={refreshData}
                tintColor={Colors.primary}
                colors={[Colors.primary]}
              />
            }
          />
        ) : (
          <FlatList
            key="profile-items-grid"
            data={items}
            keyExtractor={(item) => item.id}
            renderItem={renderItem}
            numColumns={2}
            columnWrapperStyle={styles.columnWrapper}
            ListHeaderComponent={renderHeader()}
            contentContainerStyle={styles.listContent}
            showsVerticalScrollIndicator={false}
            refreshControl={
              <RefreshControl
                refreshing={isRefreshing}
                onRefresh={refreshData}
                tintColor={Colors.primary}
                colors={[Colors.primary]}
              />
            }
          />
        )}
      </SafeAreaView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  safeArea: {
    flex: 1,
  },
  listContent: {
    paddingBottom: 110,
  },
  columnWrapper: {
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.xl,
  },
  ratingSummaryCard: {
    marginHorizontal: Spacing.xl,
    marginBottom: Spacing.md,
    padding: Spacing.lg,
    borderRadius: Radius.xl,
    backgroundColor: Colors.card,
    borderWidth: 1,
    borderColor: Colors.borderLight,
  },
  ratingScoreWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  ratingBig: {
    fontFamily: Typography.fontFamily.brand,
    fontSize: 28,
    fontWeight: Typography.fontWeight.bold,
    color: Colors.text,
  },
  ratingCountText: {
    fontSize: Typography.fontSize.xs,
    color: Colors.textSecondary,
    marginTop: 3,
  },
  footerLoader: {
    paddingVertical: Spacing.xl,
    alignItems: 'center',
  },
  emptyCard: {
    marginHorizontal: Spacing.xl,
    marginTop: Spacing.md,
    padding: Spacing.xxl,
    borderRadius: Radius.xl,
    backgroundColor: Colors.card,
    borderWidth: 1,
    borderColor: Colors.borderLight,
    alignItems: 'center',
  },
  emptyIconCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: Colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.md,
  },
  emptyTitle: {
    fontFamily: Typography.fontFamily.brand,
    fontSize: Typography.fontSize.base,
    fontWeight: Typography.fontWeight.bold,
    color: Colors.text,
    marginBottom: 4,
  },
  emptySubtitle: {
    fontSize: Typography.fontSize.xs + 1,
    color: Colors.textSecondary,
    textAlign: 'center',
    lineHeight: 19,
  },
});
