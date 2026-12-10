import React from 'react';
import {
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
import { ListingsHeader } from '../components/ListingsHeader';
import { ListingsStatusTabs } from '../components/ListingsStatusTabs';
import { ListingCard } from '../components/ListingCard';
import { ListingActionModal } from '../components/ListingActionModal';
import { useListings } from '../hooks/useListings';
import { ListingItem } from '../types/listings.types';
import { Colors } from '@/theme/colors';
import { Radius } from '@/theme/radius';
import { Spacing } from '@/theme/spacing';
import { Typography } from '@/theme/typography';

export const ListingsScreen: React.FC = () => {
  const {
    activeStatus,
    setActiveStatus,
    listings,
    isRefreshing,
    selectedListing,
    isActionModalVisible,
    refreshListings,
    handleBack,
    handleAddNewListing,
    handleOpenActionMenu,
    handleCloseActionMenu,
    handleToggleStatus,
    handleDeleteListing,
  } = useListings();

  const renderItem = ({ item }: { item: ListingItem }) => (
    <ListingCard item={item} onOpenMenu={handleOpenActionMenu} />
  );

  return (
    <View style={styles.container}>
      <StatusBar style="dark" />
      <SafeAreaView edges={['top']} style={styles.safeArea}>
        {/* Header */}
        <ListingsHeader
          onBack={handleBack}
          onAddNew={handleAddNewListing}
          totalCount={listings.length}
        />

        {/* Status Filters */}
        <ListingsStatusTabs
          activeStatus={activeStatus}
          onSelectStatus={setActiveStatus}
        />

        {/* 2-Column Grid */}
        <FlatList
          data={listings}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
          numColumns={2}
          columnWrapperStyle={styles.columnWrapper}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={isRefreshing}
              onRefresh={refreshListings}
              tintColor={Colors.primary}
              colors={[Colors.primary]}
            />
          }
          ListEmptyComponent={
            <View style={styles.emptyCard}>
              <View style={styles.emptyIconCircle}>
                <Ionicons name="shirt-outline" size={30} color={Colors.primary} />
              </View>
              <Text style={styles.emptyTitle}>No listings found</Text>
              <Text style={styles.emptySubtitle}>
                You haven't listed any items under this status yet.
              </Text>
              <TouchableOpacity
                style={styles.emptyCta}
                onPress={handleAddNewListing}
                activeOpacity={0.85}
              >
                <Ionicons name="add" size={16} color={Colors.textLight} />
                <Text style={styles.emptyCtaText}>Add New Listing</Text>
              </TouchableOpacity>
            </View>
          }
        />

        {/* Action Bottom Sheet */}
        <ListingActionModal
          visible={isActionModalVisible}
          item={selectedListing}
          onClose={handleCloseActionMenu}
          onToggleStatus={handleToggleStatus}
          onDelete={handleDeleteListing}
        />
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
    paddingTop: Spacing.sm,
    paddingBottom: 110, // Full clearance above global bottom tab bar
  },
  columnWrapper: {
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.xl,
  },
  emptyCard: {
    marginHorizontal: Spacing.xl,
    marginTop: Spacing.xxl,
    padding: Spacing.xxl,
    borderRadius: Radius.xl,
    backgroundColor: Colors.card,
    borderWidth: 1,
    borderColor: Colors.borderLight,
    alignItems: 'center',
  },
  emptyIconCircle: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: Colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.md,
  },
  emptyTitle: {
    fontFamily: Typography.fontFamily.brand,
    fontSize: 17,
    fontWeight: '700',
    color: Colors.text,
    marginBottom: 4,
  },
  emptySubtitle: {
    fontSize: 13,
    color: Colors.textSecondary,
    textAlign: 'center',
    lineHeight: 19,
    marginBottom: Spacing.lg,
  },
  emptyCta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: Colors.primary,
    paddingHorizontal: Spacing.xl,
    paddingVertical: Spacing.sm + 3,
    borderRadius: Radius.full,
  },
  emptyCtaText: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.textLight,
  },
});
