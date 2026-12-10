import React from 'react';
import {
  Image,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { DiscoverProduct } from '../types/discover.types';
import { Colors } from '@/theme/colors';
import { Typography } from '@/theme/typography';
import { Radius } from '@/theme/radius';
import { Spacing } from '@/theme/spacing';

interface DiscoverProductCardProps {
  product: DiscoverProduct;
  onToggleFavorite: (id: string) => void;
  onPress?: (product: DiscoverProduct) => void;
}

export const DiscoverProductCard: React.FC<DiscoverProductCardProps> = ({
  product,
  onToggleFavorite,
  onPress,
}) => {
  return (
    <TouchableOpacity
      style={styles.container}
      onPress={() => onPress?.(product)}
      activeOpacity={0.85}
      accessibilityRole="button"
      accessibilityLabel={`${product.title}, ${product.size}, ${product.condition}`}
    >
      {/* Product Image Thumbnail */}
      <View style={styles.imageContainer}>
        <Image
          source={product.image}
          style={styles.image}
          resizeMode="cover"
        />
        <View style={styles.thumbnailHeart}>
          <Ionicons
            name={product.isFavorite ? 'heart' : 'heart-outline'}
            size={12}
            color={product.isFavorite ? Colors.favorite : 'rgba(0,0,0,0.45)'}
          />
        </View>
      </View>

      {/* Middle Information */}
      <View style={styles.infoContainer}>
        <Text style={styles.title} numberOfLines={1}>
          {product.title}
        </Text>

        <Text style={styles.specs} numberOfLines={1}>
          {product.size} • {product.condition}
        </Text>

        {/* Distance */}
        <View style={styles.metaRow}>
          <Ionicons
            name="location-outline"
            size={13}
            color={Colors.textMuted}
            style={styles.metaIcon}
          />
          <Text style={styles.distanceText}>{product.distanceLabel}</Text>
        </View>

        {/* Swaps Count */}
        <View style={styles.metaRow}>
          <Ionicons
            name="repeat"
            size={13}
            color={Colors.primary}
            style={styles.metaIcon}
          />
          <Text style={styles.swapsText}>{product.swapsCount} swaps</Text>
        </View>
      </View>

      {/* Right Favorite Action */}
      <TouchableOpacity
        style={styles.favoriteButton}
        onPress={() => onToggleFavorite(product.id)}
        activeOpacity={0.6}
        hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
        accessibilityRole="button"
        accessibilityLabel="Favorite item"
      >
        <Ionicons
          name={product.isFavorite ? 'heart' : 'heart-outline'}
          size={22}
          color={product.isFavorite ? Colors.favorite : Colors.text}
        />
      </TouchableOpacity>
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.xl,
    paddingVertical: Spacing.md,
    backgroundColor: 'transparent',
  },
  imageContainer: {
    width: 84,
    height: 84,
    borderRadius: Radius.md,
    backgroundColor: Colors.cardSubtle,
    overflow: 'hidden',
    position: 'relative',
    borderWidth: 1,
    borderColor: Colors.borderLight,
  },
  image: {
    width: '100%',
    height: '100%',
  },
  thumbnailHeart: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: 'rgba(255, 255, 255, 0.85)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  infoContainer: {
    flex: 1,
    marginLeft: Spacing.lg,
    marginRight: Spacing.md,
    justifyContent: 'center',
  },
  title: {
    fontFamily: Typography.fontFamily.sans,
    fontSize: Typography.fontSize.base,
    fontWeight: Typography.fontWeight.semiBold,
    color: Colors.text,
    marginBottom: 3,
  },
  specs: {
    fontFamily: Typography.fontFamily.sans,
    fontSize: Typography.fontSize.sm,
    color: Colors.textSecondary,
    marginBottom: 4,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 2,
  },
  metaIcon: {
    marginRight: 4,
  },
  distanceText: {
    fontFamily: Typography.fontFamily.sans,
    fontSize: Typography.fontSize.xs,
    color: Colors.textMuted,
  },
  swapsText: {
    fontFamily: Typography.fontFamily.sans,
    fontSize: Typography.fontSize.xs,
    fontWeight: Typography.fontWeight.semiBold,
    color: Colors.primary,
  },
  favoriteButton: {
    padding: Spacing.xs,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
