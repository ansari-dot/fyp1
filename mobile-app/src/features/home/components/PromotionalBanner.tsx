import React, { useEffect, useRef, useState } from 'react';
import {
  Dimensions,
  FlatList,
  Image,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Colors, Radius, Spacing, Typography } from '@/theme';
import { PromotionalBannerData } from '../types';

interface PromotionalBannerProps {
  banners: PromotionalBannerData[];
  onPressCTA?: (banner: PromotionalBannerData) => void;
}

const { width: SCREEN_WIDTH } = Dimensions.get('window');
const CARD_WIDTH = SCREEN_WIDTH - Spacing.xl * 2;
const AUTO_SCROLL_INTERVAL = 3000; // 3 seconds

export const PromotionalBanner: React.FC<PromotionalBannerProps> = ({
  banners,
  onPressCTA,
}) => {
  const [activeIndex, setActiveIndex] = useState(0);
  const flatListRef = useRef<FlatList>(null);
  const isInteracting = useRef(false);

  // Auto-advance slider every 3 seconds
  useEffect(() => {
    if (!banners || banners.length <= 1) return;

    const timer = setInterval(() => {
      if (isInteracting.current) return;

      setActiveIndex((prevIndex) => {
        const nextIndex = (prevIndex + 1) % banners.length;
        flatListRef.current?.scrollToIndex({
          index: nextIndex,
          animated: true,
        });
        return nextIndex;
      });
    }, AUTO_SCROLL_INTERVAL);

    return () => clearInterval(timer);
  }, [banners]);

  const handleScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const scrollOffset = event.nativeEvent.contentOffset.x;
    const index = Math.round(scrollOffset / CARD_WIDTH);
    if (index >= 0 && index < banners.length && index !== activeIndex) {
      setActiveIndex(index);
    }
  };

  const handleScrollBeginDrag = () => {
    isInteracting.current = true;
  };

  const handleScrollEndDrag = () => {
    // Resume auto-scroll after a short delay
    setTimeout(() => {
      isInteracting.current = false;
    }, 1500);
  };

  const renderBannerItem = ({ item }: { item: PromotionalBannerData }) => {
    return (
      <View style={styles.slideItem}>
        <View style={styles.imageBackground}>
          <Image
            source={item.image}
            style={[StyleSheet.absoluteFill, styles.backgroundImageStyle]}
            resizeMode="cover"
          />
          {/* High-contrast semi-transparent text backing so text is always 100% visible */}
          <View style={styles.textContainerScrim}>
            {/* Tag Badge */}
            <View style={styles.tagBadge}>
              <Text style={styles.tagText}>{item.tag}</Text>
            </View>

            {/* Headline */}
            <Text style={styles.title}>{item.title}</Text>

            {/* Description */}
            <Text style={styles.description}>{item.description}</Text>

            {/* CTA Button */}
            <Pressable
              onPress={() => onPressCTA?.(item)}
              style={({ pressed }) => [
                styles.ctaButton,
                pressed && styles.ctaPressed,
              ]}
              accessibilityRole="button"
              accessibilityLabel={item.ctaText}>
              <Text style={styles.ctaText}>{item.ctaText}</Text>
            </Pressable>
          </View>
        </View>
      </View>
    );
  };

  return (
    <View style={styles.container}>
      <View style={styles.cardWrapper}>
        <FlatList
          ref={flatListRef}
          data={banners}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          keyExtractor={(item) => item.id}
          renderItem={renderBannerItem}
          onScroll={handleScroll}
          onScrollBeginDrag={handleScrollBeginDrag}
          onScrollEndDrag={handleScrollEndDrag}
          scrollEventThrottle={16}
          getItemLayout={(_, index) => ({
            length: CARD_WIDTH,
            offset: CARD_WIDTH * index,
            index,
          })}
        />

        {/* Slider Pagination Dots */}
        <View style={styles.paginationContainer}>
          {banners.map((_, index) => {
            const isActive = index === activeIndex;
            return (
              <View
                key={index}
                style={[
                  styles.dot,
                  isActive ? styles.activeDot : styles.inactiveDot,
                ]}
              />
            );
          })}
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: Spacing.xl,
    marginBottom: Spacing.xl,
  },
  cardWrapper: {
    width: CARD_WIDTH,
    borderRadius: Radius.xl,
    overflow: 'hidden',
    backgroundColor: '#F3EFE7',
    position: 'relative',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  slideItem: {
    width: CARD_WIDTH,
    overflow: 'hidden',
  },
  imageBackground: {
    width: CARD_WIDTH,
    minHeight: 188,
    justifyContent: 'center',
  },
  backgroundImageStyle: {
    borderRadius: Radius.xl,
  },
  textContainerScrim: {
    padding: Spacing.lg,
    paddingRight: '36%', // Keeps text left-aligned and away from the clothing rack
    justifyContent: 'center',
    alignItems: 'flex-start',
    // Very subtle minimal overlay so the banner photography is crystal clear
    backgroundColor: 'rgba(250, 249, 246, 0.12)',
    minHeight: 188,
  },
  tagBadge: {
    backgroundColor: Colors.badgeBg,
    paddingHorizontal: Spacing.sm + 2,
    paddingVertical: Spacing.xs,
    borderRadius: Radius.full,
    marginBottom: Spacing.sm,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.15,
    shadowRadius: 2,
    elevation: 1,
  },
  tagText: {
    color: Colors.badgeText,
    fontSize: Typography.fontSize.xs,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
  title: {
    fontFamily: Typography.fontFamily.brand,
    fontSize: Typography.fontSize.xl,
    lineHeight: 28,
    fontWeight: '700',
    color: Colors.text,
    letterSpacing: -0.4,
    marginBottom: Spacing.xs,
    textShadowColor: 'rgba(255, 255, 255, 0.8)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
  },
  description: {
    fontSize: Typography.fontSize.xs,
    lineHeight: 17,
    fontWeight: '500',
    color: Colors.text,
    marginBottom: Spacing.md,
    textShadowColor: 'rgba(255, 255, 255, 0.8)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  ctaButton: {
    backgroundColor: Colors.primary,
    paddingHorizontal: Spacing.md + 2,
    paddingVertical: Spacing.sm,
    borderRadius: Radius.full,
    shadowColor: Colors.primary,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
    elevation: 2,
  },
  ctaPressed: {
    opacity: 0.85,
    transform: [{ scale: 0.97 }],
  },
  ctaText: {
    color: Colors.textLight,
    fontSize: Typography.fontSize.xs + 1,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  paginationContainer: {
    position: 'absolute',
    bottom: 10,
    right: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(0, 0, 0, 0.25)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: Radius.full,
  },
  dot: {
    height: 4,
    borderRadius: 2,
  },
  activeDot: {
    width: 14,
    backgroundColor: '#FFFFFF',
  },
  inactiveDot: {
    width: 4,
    backgroundColor: 'rgba(255, 255, 255, 0.5)',
  },
});
