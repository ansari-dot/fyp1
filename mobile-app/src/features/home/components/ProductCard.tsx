import React from 'react';
import {
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Radius, Spacing, Typography } from '@/theme';
import { Product } from '../types';

interface ProductCardProps {
  product: Product;
  onPress?: (product: Product) => void;
  onFavoritePress?: (product: Product) => void;
}

export const ProductCard: React.FC<ProductCardProps> = ({
  product,
  onPress,
  onFavoritePress,
}) => {
  return (
    <Pressable
      onPress={() => onPress?.(product)}
      style={({ pressed }) => [
        styles.cardContainer,
        pressed && styles.cardPressed,
      ]}
      accessibilityRole="button"
      accessibilityLabel={`${product.title}, ${product.size}`}>
      {/* Product Image + Favorite button */}
      <View style={styles.imageContainer}>
        <Image
          source={product.image}
          style={styles.productImage}
          resizeMode="cover"
        />
        <Pressable
          onPress={() => onFavoritePress?.(product)}
          hitSlop={8}
          style={({ pressed }) => [
            styles.favoriteButton,
            pressed && styles.favoritePressed,
          ]}
          accessibilityLabel="Add to wishlist">
          <Ionicons
            name={product.isFavorite ? 'heart' : 'heart-outline'}
            size={18}
            color={product.isFavorite ? Colors.favorite : Colors.text}
          />
        </Pressable>
      </View>

      {/* Card Body */}
      <View style={styles.cardBody}>
        {/* Owner Row */}
        <View style={styles.ownerRow}>
          <Image source={product.owner.avatar} style={styles.ownerAvatar} />
          <View style={styles.ownerInfo}>
            <Text style={styles.ownerName} numberOfLines={1}>
              {product.owner.name}
            </Text>
            <View style={styles.distanceRow}>
              <Ionicons name="location-outline" size={10} color={Colors.textMuted} />
              <Text style={styles.distanceText}>{product.owner.distance}</Text>
            </View>
          </View>
        </View>

        {/* Product Title */}
        <Text style={styles.title} numberOfLines={1}>
          {product.title}
        </Text>

        {/* Size & Condition */}
        <Text style={styles.detailsText} numberOfLines={1}>
          {product.size} <Text style={styles.bullet}>•</Text> {product.condition}
        </Text>

        {/* Swaps Count */}
        <View style={styles.swapsRow}>
          <Ionicons name="repeat" size={13} color={Colors.textSecondary} />
          <Text style={styles.swapsText}>{product.swapsCount} swaps</Text>
        </View>
      </View>
    </Pressable>
  );
};

const styles = StyleSheet.create({
  cardContainer: {
    width: 172,
    backgroundColor: '#FFFFFF',
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Colors.border,
    overflow: 'hidden',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 2,
  },
  cardPressed: {
    opacity: 0.9,
    transform: [{ scale: 0.98 }],
  },
  imageContainer: {
    width: '100%',
    height: 160,
    backgroundColor: '#F3EFE7',
    position: 'relative',
  },
  productImage: {
    width: '100%',
    height: '100%',
  },
  favoriteButton: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 30,
    height: 30,
    borderRadius: Radius.full,
    backgroundColor: Colors.favoriteBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  favoritePressed: {
    transform: [{ scale: 0.9 }],
  },
  cardBody: {
    padding: Spacing.md,
  },
  ownerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs + 2,
    marginBottom: Spacing.xs + 2,
  },
  ownerAvatar: {
    width: 22,
    height: 22,
    borderRadius: 11,
  },
  ownerInfo: {
    flex: 1,
  },
  ownerName: {
    fontSize: Typography.fontSize.xs,
    fontWeight: '600',
    color: Colors.text,
  },
  distanceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  distanceText: {
    fontSize: 9,
    color: Colors.textMuted,
  },
  title: {
    fontSize: Typography.fontSize.sm + 1,
    fontWeight: '700',
    color: Colors.text,
    letterSpacing: -0.2,
    marginBottom: 2,
  },
  detailsText: {
    fontSize: Typography.fontSize.xs,
    color: Colors.textSecondary,
    marginBottom: Spacing.xs + 2,
  },
  bullet: {
    color: Colors.textMuted,
  },
  swapsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  swapsText: {
    fontSize: Typography.fontSize.xs,
    fontWeight: '600',
    color: Colors.textSecondary,
  },
});
