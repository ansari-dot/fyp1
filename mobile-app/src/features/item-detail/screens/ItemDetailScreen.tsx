import React from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useLocalSearchParams } from 'expo-router';
import { Colors } from '@/theme/colors';
import { Radius } from '@/theme/radius';
import { Spacing } from '@/theme/spacing';
import { ItemDetailGallery } from '../components/ItemDetailGallery';
import { ItemOwnerCard } from '../components/ItemOwnerCard';
import { ItemInfoSection } from '../components/ItemInfoSection';
import { ItemSpecsSection } from '../components/ItemSpecsSection';
import { ItemDescriptionSection } from '../components/ItemDescriptionSection';
import { ItemMeetupSection } from '../components/ItemMeetupSection';
import { ItemActionButtons } from '../components/ItemActionButtons';
import { SwapProposalModal } from '../components/SwapProposalModal';
import { useItemDetail } from '../hooks/useItemDetail';

export const ItemDetailScreen: React.FC = () => {
  const params = useLocalSearchParams<{ id?: string }>();
  const {
    item,
    isLoading,
    error,
    reloadDetail,
    activeImageIndex,
    isFavorite,
    isFollowing,
    showSwapModal,
    selectedOfferId,
    swapNote,
    setSwapNote,
    isSubmitting,
    myPieces,
    handleBack,
    handleToggleFavorite,
    handleToggleFollow,
    handleSelectImage,
    handleOpenSwapModal,
    handleCloseSwapModal,
    handleSelectOffer,
    handleSendSwapRequest,
    handleMessageOwner,
    handleOpenOptions,
    handleViewOwnerProfile,
    handleMeetupPress,
  } = useItemDetail(params.id);

  if (isLoading && !item) {
    return (
      <View style={styles.centered}>
        <StatusBar style="dark" />
        <ActivityIndicator size="large" color={Colors.primary} />
      </View>
    );
  }

  if (error || !item) {
    return (
      <View style={styles.centered}>
        <StatusBar style="dark" />
        <Text style={styles.errorText}>{error || 'Item not found.'}</Text>
        <TouchableOpacity style={styles.retryButton} onPress={reloadDetail}>
          <Text style={styles.retryText}>Retry</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.backLink} onPress={handleBack}>
          <Text style={styles.backLinkText}>Go Back</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <StatusBar style="dark" />

      <ScrollView
        showsVerticalScrollIndicator={false}
        bounces={false}
        contentContainerStyle={styles.scrollContent}
      >
        <ItemDetailGallery
          item={item}
          activeIndex={activeImageIndex}
          onSelectIndex={handleSelectImage}
          isFavorite={isFavorite}
          onToggleFavorite={handleToggleFavorite}
          onBack={handleBack}
          onOptions={handleOpenOptions}
        />

        <View style={styles.contentCard}>
          <ItemOwnerCard
            owner={item.owner}
            onPressProfile={handleViewOwnerProfile}
          />

          <ItemInfoSection item={item} />
          <ItemDescriptionSection description={item.description} />
          <ItemSpecsSection item={item} />
          <ItemMeetupSection range={item.meetupRange} onPress={handleMeetupPress} />
        </View>
      </ScrollView>

      <ItemActionButtons
        onRequestSwap={handleOpenSwapModal}
        onMessage={handleMessageOwner}
      />

      <SwapProposalModal
        visible={showSwapModal}
        item={item}
        myPieces={myPieces}
        selectedOfferId={selectedOfferId}
        onSelectOffer={handleSelectOffer}
        note={swapNote}
        onChangeNote={setSwapNote}
        onSubmit={handleSendSwapRequest}
        onClose={handleCloseSwapModal}
        isSubmitting={isSubmitting}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  centered: {
    flex: 1,
    backgroundColor: Colors.background,
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.xl,
  },
  errorText: {
    fontSize: 15,
    color: Colors.text,
    textAlign: 'center',
    marginBottom: Spacing.md,
  },
  retryButton: {
    backgroundColor: Colors.primary,
    paddingHorizontal: Spacing.xl,
    paddingVertical: Spacing.sm,
    borderRadius: Radius.md,
    marginBottom: Spacing.sm,
  },
  retryText: {
    color: '#FFFFFF',
    fontWeight: '600',
  },
  backLink: {
    padding: Spacing.sm,
  },
  backLinkText: {
    color: Colors.textMuted,
    fontSize: 14,
  },
  scrollContent: {
    paddingBottom: Spacing.xl,
  },
  contentCard: {
    backgroundColor: Colors.background,
    marginTop: -Radius.xxl,
    borderTopLeftRadius: Radius.xxl,
    borderTopRightRadius: Radius.xxl,
    paddingTop: Spacing.lg,
    paddingHorizontal: Spacing.xl,
  },
});
