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
import { SwapsHeader } from '../components/SwapsHeader';
import { SwapsStatusTabs } from '../components/SwapsStatusTabs';
import { SwapCard } from '../components/SwapCard';
import { ReviewModal } from '../components/ReviewModal';
import { useSwaps } from '../hooks/useSwaps';
import { SwapItem } from '../types/swaps.types';
import { Colors } from '@/theme/colors';
import { Radius } from '@/theme/radius';
import { Spacing } from '@/theme/spacing';
import { Typography } from '@/theme/typography';

export const SwapsScreen: React.FC = () => {
  const {
    activeStatus,
    setActiveStatus,
    swaps,
    isLoading,
    isRefreshing,
    error,
    refreshSwaps,
    handleBack,
    handleAcceptSwap,
    handleRejectSwap,
    handleCompleteSwap,
    handlePartnerPress,
    handleSwapPress,
    reviewModalSwap,
    isSubmittingReview,
    reviewError,
    openReviewModal,
    closeReviewModal,
    handleSubmitReview,
  } = useSwaps();

  const renderItem = ({ item }: { item: SwapItem }) => (
    <SwapCard
      swap={item}
      onPress={handleSwapPress}
      onPressPartner={handlePartnerPress}
      onAccept={handleAcceptSwap}
      onReject={handleRejectSwap}
      onComplete={handleCompleteSwap}
      onReview={openReviewModal}
    />
  );

  return (
    <View style={styles.container}>
      <StatusBar style="dark" />
      <SafeAreaView edges={['top']} style={styles.safeArea}>
        <SwapsHeader onBack={handleBack} activeCount={swaps.length} />

        <SwapsStatusTabs
          activeStatus={activeStatus}
          onSelectStatus={setActiveStatus}
        />

        {error && (
          <TouchableOpacity style={styles.errorBanner} onPress={refreshSwaps} activeOpacity={0.8}>
            <Text style={styles.errorText}>{error} Tap to retry.</Text>
          </TouchableOpacity>
        )}

        {isLoading && swaps.length === 0 ? (
          <View style={styles.loadingWrap}>
            <ActivityIndicator size="large" color={Colors.primary} />
          </View>
        ) : (
          <FlatList
            data={swaps}
            keyExtractor={(item) => item.id}
            renderItem={renderItem}
            contentContainerStyle={styles.listContent}
            showsVerticalScrollIndicator={false}
            refreshControl={
              <RefreshControl
                refreshing={isRefreshing}
                onRefresh={refreshSwaps}
                tintColor={Colors.primary}
                colors={[Colors.primary]}
              />
            }
            ListEmptyComponent={
              <View style={styles.emptyContainer}>
                <View style={styles.emptyIconCircle}>
                  <Ionicons name="repeat-outline" size={30} color={Colors.primary} />
                </View>
                <Text style={styles.emptyTitle}>No swaps found</Text>
                <Text style={styles.emptySubtitle}>
                  No trades match this status. Explore listings to send a new swap request!
                </Text>
              </View>
            }
          />
        )}

        <ReviewModal
          visible={Boolean(reviewModalSwap)}
          swap={reviewModalSwap}
          isSubmitting={isSubmittingReview}
          errorMessage={reviewError}
          onClose={closeReviewModal}
          onSubmit={handleSubmitReview}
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
    paddingBottom: 110,
  },
  loadingWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  errorBanner: {
    marginHorizontal: Spacing.xl,
    marginBottom: Spacing.sm,
    padding: Spacing.sm,
    borderRadius: 10,
    backgroundColor: '#FEF2F2',
  },
  errorText: {
    color: '#B91C1C',
    fontSize: 13,
    textAlign: 'center',
  },
  emptyContainer: {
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
    marginBottom: 6,
  },
  emptySubtitle: {
    fontSize: 13,
    color: Colors.textSecondary,
    textAlign: 'center',
    lineHeight: 19,
  },
});
