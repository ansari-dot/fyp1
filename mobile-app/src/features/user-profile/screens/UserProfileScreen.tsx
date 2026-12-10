import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
  RefreshControl,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { ReviewCard } from '@/components/ReviewCard';
import { swapperOfWeekService } from '@/services/api/swapperOfWeek.service';
import { Colors } from '@/theme/colors';
import { Typography } from '@/theme/typography';
import { Radius } from '@/theme/radius';
import { Spacing } from '@/theme/spacing';
import { useUserProfile } from '../hooks/useUserProfile';
import { PublicUserListing, PublicUserReview } from '../types/user-profile.types';

export const UserProfileScreen: React.FC = () => {
  const router = useRouter();
  const params = useLocalSearchParams<{ id?: string }>();
  const userId = params.id ? String(params.id) : '';

  const {
    isSelf,
    profile,
    listings,
    reviews,
    activeTab,
    setActiveTab,
    isLoading,
    isRefreshing,
    isBlocked,
    error,
    refresh,
    handleBack,
    handleBlockUser,
    handleUnblockUser,
    handleListingPress,
  } = useUserProfile(userId);

  const [weeklyBadge, setWeeklyBadge] = useState<string | null>(null);

  useEffect(() => {
    if (!profile?.id) {
      setWeeklyBadge(null);
      return;
    }
    let mounted = true;
    void swapperOfWeekService.getCurrentSwappers(false).then((swappers) => {
      if (mounted) {
        setWeeklyBadge(swapperOfWeekService.findUserBadge(swappers, profile.id));
      }
    });
    return () => {
      mounted = false;
    };
  }, [profile?.id]);

  if (isLoading && !profile && !error) {
    return (
      <View style={styles.centerScreen}>
        <StatusBar style="dark" />
        <ActivityIndicator size="large" color={Colors.primary} />
      </View>
    );
  }

  if (!profile) {
    return (
      <View style={styles.container}>
        <StatusBar style="dark" />
        <SafeAreaView edges={['top']} style={styles.safeArea}>
          <View style={styles.topBar}>
            <TouchableOpacity onPress={handleBack} style={styles.iconBtn}>
              <Ionicons name="arrow-back" size={22} color={Colors.text} />
            </TouchableOpacity>
            <Text style={styles.topTitle}>User Profile</Text>
            <View style={styles.iconBtnPlaceholder} />
          </View>

          <View style={styles.unavailableBox}>
            <Ionicons
              name={isBlocked ? 'ban-outline' : 'person-remove-outline'}
              size={48}
              color={Colors.textMuted}
            />
            <Text style={styles.unavailableTitle}>
              {isBlocked ? 'Blocked User' : 'Profile Unavailable'}
            </Text>
            <Text style={styles.unavailableSubtitle}>
              {error || 'This profile is private, blocked, or no longer active.'}
            </Text>
            {isBlocked && (
              <TouchableOpacity style={styles.primaryPillBtn} onPress={handleUnblockUser}>
                <Text style={styles.primaryPillText}>Unblock User</Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity style={styles.secondaryPillBtn} onPress={handleBack}>
              <Text style={styles.secondaryPillText}>Go Back</Text>
            </TouchableOpacity>
          </View>
        </SafeAreaView>
      </View>
    );
  }

  const renderHeader = () => (
    <View>
      <View style={styles.profileCard}>
        <Image source={profile.avatar} style={styles.avatar} resizeMode="cover" />
        <View style={styles.nameRow}>
          <Text style={styles.nameText}>{profile.name}</Text>
          {profile.isVerified && (
            <View style={styles.verifiedBadge}>
              <Ionicons name="checkmark-circle" size={14} color={Colors.primary} />
              <Text style={styles.verifiedText}>Verified</Text>
            </View>
          )}
          {weeklyBadge && (
            <View style={styles.weeklyBadge}>
              <Ionicons name="trophy" size={13} color={Colors.accent} />
              <Text style={styles.weeklyText}>{weeklyBadge}</Text>
            </View>
          )}
        </View>

        <Text style={styles.metaText}>
          {profile.location ? `${profile.location} • ` : ''}
          {profile.joinedLabel}
        </Text>

        {profile.isProfilePublic && profile.bio ? (
          <Text style={styles.bioText}>{profile.bio}</Text>
        ) : null}

        {isSelf && (
          <TouchableOpacity
            style={styles.editSelfBtn}
            onPress={() => router.push('/profile-detail')}
          >
            <Text style={styles.editSelfText}>Edit My Profile</Text>
          </TouchableOpacity>
        )}
      </View>

      {!profile.isProfilePublic && !isSelf ? (
        <View style={styles.privateNotice}>
          <Ionicons name="lock-closed-outline" size={28} color={Colors.textMuted} />
          <Text style={styles.privateTitle}>Private Wardrobe</Text>
          <Text style={styles.privateSubtitle}>
            This member keeps their wardrobe listings and swap history private.
          </Text>
        </View>
      ) : (
        <>
          {/* Stats Bar */}
          <View style={styles.statsRow}>
            <View style={styles.statCol}>
              <Text style={styles.statValue}>{profile.stats.activeListings}</Text>
              <Text style={styles.statLabel}>Listings</Text>
            </View>
            <View style={styles.statDivider} />
            <View style={styles.statCol}>
              <Text style={styles.statValue}>{profile.stats.completedSwaps}</Text>
              <Text style={styles.statLabel}>Swaps</Text>
            </View>
            <View style={styles.statDivider} />
            <View style={styles.statCol}>
              <Text style={styles.statValue}>
                {profile.stats.avgRating !== null ? `${profile.stats.avgRating} ★` : 'New'}
              </Text>
              <Text style={styles.statLabel}>
                {profile.stats.reviewCount > 0 ? `${profile.stats.reviewCount} Reviews` : 'Rating'}
              </Text>
            </View>
          </View>

          {/* Tabs */}
          <View style={styles.tabsRow}>
            <TouchableOpacity
              style={[styles.tabItem, activeTab === 'listings' && styles.tabItemActive]}
              onPress={() => setActiveTab('listings')}
            >
              <Text style={[styles.tabText, activeTab === 'listings' && styles.tabTextActive]}>
                Wardrobe ({listings.length})
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.tabItem, activeTab === 'reviews' && styles.tabItemActive]}
              onPress={() => setActiveTab('reviews')}
            >
              <Text style={[styles.tabText, activeTab === 'reviews' && styles.tabTextActive]}>
                Reviews ({reviews.length})
              </Text>
            </TouchableOpacity>
          </View>
        </>
      )}
    </View>
  );

  const renderListing = ({ item }: { item: PublicUserListing }) => (
    <TouchableOpacity
      style={styles.listingCard}
      onPress={() => handleListingPress(item)}
      activeOpacity={0.85}
    >
      <Image source={item.image} style={styles.listingImg} resizeMode="cover" />
      <View style={styles.listingBody}>
        <Text style={styles.listingTitle} numberOfLines={1}>
          {item.title}
        </Text>
        <Text style={styles.listingMeta} numberOfLines={1}>
          Size {item.size} • {item.condition}
        </Text>
      </View>
    </TouchableOpacity>
  );

  const renderReview = ({ item }: { item: PublicUserReview }) => (
    <ReviewCard review={item} />
  );

  const isPrivateView = !profile.isProfilePublic && !isSelf;

  return (
    <View style={styles.container}>
      <StatusBar style="dark" />
      <SafeAreaView edges={['top']} style={styles.safeArea}>
        <View style={styles.topBar}>
          <TouchableOpacity onPress={handleBack} style={styles.iconBtn}>
            <Ionicons name="arrow-back" size={22} color={Colors.text} />
          </TouchableOpacity>
          <Text style={styles.topTitle} numberOfLines={1}>
            {profile.name}
          </Text>
          {!isSelf ? (
            <TouchableOpacity onPress={handleBlockUser} style={styles.iconBtn}>
              <Ionicons name="ban-outline" size={20} color="#B91C1C" />
            </TouchableOpacity>
          ) : (
            <View style={styles.iconBtnPlaceholder} />
          )}
        </View>

        {isPrivateView ? (
          renderHeader()
        ) : activeTab === 'listings' ? (
          <FlatList
            key="listings-grid"
            data={listings}
            numColumns={2}
            keyExtractor={(item) => item.id}
            renderItem={renderListing}
            columnWrapperStyle={styles.gridRow}
            ListHeaderComponent={renderHeader}
            ListEmptyComponent={
              <View style={styles.emptyBox}>
                <Text style={styles.emptyText}>No available listings right now.</Text>
              </View>
            }
            contentContainerStyle={styles.listContent}
            refreshControl={
              <RefreshControl refreshing={isRefreshing} onRefresh={refresh} tintColor={Colors.primary} />
            }
          />
        ) : (
          <FlatList
            key="reviews-list"
            data={reviews}
            keyExtractor={(item) => item.id}
            renderItem={renderReview}
            ListHeaderComponent={renderHeader}
            ListEmptyComponent={
              <View style={styles.emptyBox}>
                <Text style={styles.emptyText}>No swap reviews yet.</Text>
              </View>
            }
            contentContainerStyle={styles.listContent}
            refreshControl={
              <RefreshControl refreshing={isRefreshing} onRefresh={refresh} tintColor={Colors.primary} />
            }
          />
        )}
      </SafeAreaView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  safeArea: { flex: 1 },
  flexOne: { flex: 1 },
  centerScreen: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: Colors.background },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.xl,
    paddingVertical: Spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Colors.borderLight,
  },
  topTitle: {
    flex: 1,
    textAlign: 'center',
    fontFamily: Typography.fontFamily.brand,
    fontSize: Typography.fontSize.lg,
    fontWeight: Typography.fontWeight.bold,
    color: Colors.text,
  },
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: Colors.card,
    borderWidth: 1,
    borderColor: Colors.borderLight,
    justifyContent: 'center',
    alignItems: 'center',
  },
  iconBtnPlaceholder: { width: 36, height: 36 },
  profileCard: {
    alignItems: 'center',
    paddingHorizontal: Spacing.xl,
    paddingVertical: Spacing.xl,
  },
  avatar: {
    width: 84,
    height: 84,
    borderRadius: 42,
    backgroundColor: '#EAE6DE',
    marginBottom: Spacing.md,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  nameText: {
    fontFamily: Typography.fontFamily.brand,
    fontSize: Typography.fontSize.xl,
    fontWeight: Typography.fontWeight.bold,
    color: Colors.text,
  },
  verifiedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#E8EFE9',
    paddingHorizontal: Spacing.sm,
    paddingVertical: 3,
    borderRadius: Radius.full,
  },
  verifiedText: {
    fontSize: Typography.fontSize.xs,
    fontWeight: Typography.fontWeight.semiBold,
    color: Colors.primary,
  },
  weeklyBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: Colors.accentLight,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 3,
    borderRadius: Radius.full,
  },
  weeklyText: {
    fontSize: Typography.fontSize.xs,
    fontWeight: Typography.fontWeight.semiBold,
    color: '#8A6327',
  },
  metaText: {
    marginTop: Spacing.xs,
    fontSize: Typography.fontSize.sm,
    color: Colors.textSecondary,
  },
  bioText: {
    marginTop: Spacing.md,
    fontSize: Typography.fontSize.base,
    color: Colors.text,
    textAlign: 'center',
    lineHeight: 20,
  },
  editSelfBtn: {
    marginTop: Spacing.md,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm,
    borderRadius: Radius.full,
    backgroundColor: Colors.primary,
  },
  editSelfText: {
    color: Colors.textLight,
    fontWeight: Typography.fontWeight.semiBold,
    fontSize: Typography.fontSize.sm,
  },
  statsRow: {
    flexDirection: 'row',
    marginHorizontal: Spacing.xl,
    paddingVertical: Spacing.md,
    backgroundColor: Colors.card,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Colors.borderLight,
  },
  statCol: { flex: 1, alignItems: 'center' },
  statDivider: { width: 1, backgroundColor: Colors.borderLight },
  statValue: {
    fontFamily: Typography.fontFamily.sans,
    fontSize: Typography.fontSize.lg,
    fontWeight: Typography.fontWeight.bold,
    color: Colors.text,
  },
  statLabel: {
    fontSize: Typography.fontSize.xs,
    color: Colors.textMuted,
    marginTop: 2,
  },
  tabsRow: {
    flexDirection: 'row',
    marginTop: Spacing.lg,
    marginHorizontal: Spacing.xl,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderLight,
  },
  tabItem: {
    flex: 1,
    paddingVertical: Spacing.md,
    alignItems: 'center',
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  tabItemActive: { borderBottomColor: Colors.primary },
  tabText: {
    fontSize: Typography.fontSize.base,
    color: Colors.textMuted,
    fontWeight: Typography.fontWeight.medium,
  },
  tabTextActive: {
    color: Colors.primary,
    fontWeight: Typography.fontWeight.bold,
  },
  listContent: { paddingBottom: Spacing.xxxl },
  gridRow: {
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.xl,
    marginTop: Spacing.md,
  },
  listingCard: {
    width: '48%',
    backgroundColor: Colors.card,
    borderRadius: Radius.lg,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: Colors.borderLight,
  },
  listingImg: { width: '100%', height: 150, backgroundColor: '#EAE6DE' },
  listingBody: { padding: Spacing.md },
  listingTitle: {
    fontSize: Typography.fontSize.base,
    fontWeight: Typography.fontWeight.semiBold,
    color: Colors.text,
  },
  listingMeta: {
    fontSize: Typography.fontSize.xs,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  reviewCard: {
    marginHorizontal: Spacing.xl,
    marginTop: Spacing.md,
    padding: Spacing.lg,
    backgroundColor: Colors.card,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Colors.borderLight,
  },
  reviewHeader: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
  reviewerAvatar: { width: 36, height: 36, borderRadius: 18, backgroundColor: '#EAE6DE' },
  reviewerName: { fontSize: Typography.fontSize.base, fontWeight: Typography.fontWeight.semiBold, color: Colors.text },
  reviewDate: { fontSize: Typography.fontSize.xs, color: Colors.textMuted },
  ratingPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FDF6E9',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: Radius.full,
  },
  ratingText: { fontSize: Typography.fontSize.xs, fontWeight: Typography.fontWeight.bold, color: '#B88232' },
  reviewComment: { marginTop: Spacing.sm, fontSize: Typography.fontSize.sm, color: Colors.text, lineHeight: 20 },
  privateNotice: {
    margin: Spacing.xl,
    padding: Spacing.xxl,
    borderRadius: Radius.xl,
    backgroundColor: Colors.card,
    borderWidth: 1,
    borderColor: Colors.borderLight,
    alignItems: 'center',
  },
  privateTitle: {
    marginTop: Spacing.md,
    fontSize: Typography.fontSize.lg,
    fontWeight: Typography.fontWeight.bold,
    color: Colors.text,
  },
  privateSubtitle: {
    marginTop: Spacing.xs,
    fontSize: Typography.fontSize.sm,
    color: Colors.textSecondary,
    textAlign: 'center',
  },
  unavailableBox: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: Spacing.xxl,
    gap: Spacing.md,
  },
  unavailableTitle: {
    fontFamily: Typography.fontFamily.brand,
    fontSize: Typography.fontSize.xl,
    fontWeight: Typography.fontWeight.bold,
    color: Colors.text,
  },
  unavailableSubtitle: {
    fontSize: Typography.fontSize.base,
    color: Colors.textSecondary,
    textAlign: 'center',
  },
  primaryPillBtn: {
    paddingHorizontal: Spacing.xl,
    paddingVertical: Spacing.md,
    borderRadius: Radius.full,
    backgroundColor: Colors.primary,
  },
  primaryPillText: { color: Colors.textLight, fontWeight: Typography.fontWeight.semiBold },
  secondaryPillBtn: {
    paddingHorizontal: Spacing.xl,
    paddingVertical: Spacing.md,
    borderRadius: Radius.full,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  secondaryPillText: { color: Colors.text, fontWeight: Typography.fontWeight.medium },
  emptyBox: { paddingVertical: Spacing.xxl, alignItems: 'center' },
  emptyText: { color: Colors.textMuted, fontSize: Typography.fontSize.base },
});
