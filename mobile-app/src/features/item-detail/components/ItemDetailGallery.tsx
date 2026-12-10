import React from 'react';
import {
  Dimensions,
  Image,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '@/theme/colors';
import { Typography } from '@/theme/typography';
import { ItemDetailModel } from '../types/item-detail.types';

const { width: SCREEN_WIDTH } = Dimensions.get('window');
const GALLERY_HEIGHT = SCREEN_WIDTH * 0.9; // Balanced hero height so detail sections fit cleanly above action bar

interface ItemDetailGalleryProps {
  item: ItemDetailModel;
  activeIndex: number;
  onSelectIndex: (index: number) => void;
  isFavorite: boolean;
  onToggleFavorite: () => void;
  onBack: () => void;
  onOptions: () => void;
}

export const ItemDetailGallery: React.FC<ItemDetailGalleryProps> = ({
  item,
  activeIndex,
  onSelectIndex,
  isFavorite,
  onToggleFavorite,
  onBack,
  onOptions,
}) => {
  const insets = useSafeAreaInsets();
  const topInset = Math.max(insets.top, Platform.OS === 'android' ? 24 : 12);

  const handleScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const offsetX = e.nativeEvent.contentOffset.x;
    const index = Math.round(offsetX / SCREEN_WIDTH);
    if (index !== activeIndex && index >= 0 && index < item.images.length) {
      onSelectIndex(index);
    }
  };

  return (
    <View style={styles.container}>
      {/* Horizontal Image Gallery */}
      <ScrollView
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={handleScroll}
        style={styles.galleryScroll}
      >
        {item.images.map((imgSrc, idx) => (
          <View key={idx} style={styles.imageWrapper}>
            <Image
              source={imgSrc}
              style={styles.image}
              resizeMode="cover"
            />
          </View>
        ))}
      </ScrollView>

      {/* Floating Top Header Bar */}
      <View style={[styles.topHeader, { top: topInset }]}>
        {/* Back Button */}
        <TouchableOpacity
          onPress={onBack}
          style={styles.circleButton}
          activeOpacity={0.8}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          accessibilityRole="button"
          accessibilityLabel="Back"
        >
          <Ionicons name="arrow-back" size={20} color={Colors.text} />
        </TouchableOpacity>

        {/* Right Action Buttons */}
        <View style={styles.rightButtonsRow}>
          {/* Favorite Button */}
          <TouchableOpacity
            onPress={onToggleFavorite}
            style={[styles.circleButton, isFavorite && styles.favoriteActiveCircle]}
            activeOpacity={0.8}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            accessibilityRole="button"
            accessibilityLabel="Add to wishlist"
          >
            <Ionicons
              name={isFavorite ? 'heart' : 'heart-outline'}
              size={20}
              color={isFavorite ? '#FFFFFF' : Colors.text}
            />
          </TouchableOpacity>

          {/* Options Menu Button */}
          <TouchableOpacity
            onPress={onOptions}
            style={styles.circleButton}
            activeOpacity={0.8}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            accessibilityRole="button"
            accessibilityLabel="Options"
          >
            <Ionicons name="ellipsis-vertical" size={18} color={Colors.text} />
          </TouchableOpacity>
        </View>
      </View>

      {/* Pagination Badge (1/5) in bottom right corner */}
      <View style={styles.paginationBadge}>
        <Text style={styles.paginationText}>
          {activeIndex + 1}/{item.images.length}
        </Text>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    width: SCREEN_WIDTH,
    height: GALLERY_HEIGHT,
    backgroundColor: '#EDE8E0', // Natural warm garment backdrop
    position: 'relative',
  },
  galleryScroll: {
    width: SCREEN_WIDTH,
    height: GALLERY_HEIGHT,
  },
  imageWrapper: {
    width: SCREEN_WIDTH,
    height: GALLERY_HEIGHT,
  },
  image: {
    width: '100%',
    height: '100%',
  },
  topHeader: {
    position: 'absolute',
    left: 18,
    right: 18,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    zIndex: 10,
  },
  rightButtonsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  circleButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255, 255, 255, 0.85)',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.12,
    shadowRadius: 4,
    elevation: 3,
  },
  favoriteActiveCircle: {
    backgroundColor: '#2D4A3E', // Forest green circle with white heart matching screenshot aesthetic
  },
  paginationBadge: {
    position: 'absolute',
    right: 20,
    bottom: 34,
    backgroundColor: 'rgba(28, 25, 23, 0.65)',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 14,
    zIndex: 5,
  },
  paginationText: {
    fontFamily: Typography.fontFamily.sans,
    fontSize: 12,
    fontWeight: '600',
    color: '#FFFFFF',
    letterSpacing: 0.5,
  },
});
