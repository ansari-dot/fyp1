import React from 'react';
import {
  Image,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Radius, Typography } from '@/theme';
import { NearbySwapItem } from '../types';

interface NearbySwapCardProps {
  item: NearbySwapItem;
  onPress?: (item: NearbySwapItem) => void;
  onFavoritePress?: (item: NearbySwapItem) => void;
}

export const NearbySwapCard: React.FC<NearbySwapCardProps> = ({
  item,
  onPress,
  onFavoritePress,
}) => {
  return (
    <Pressable
      onPress={() => onPress?.(item)}
      style={({ pressed }) => [
        styles.cardContainer,
        pressed && styles.cardPressed,
      ]}
      accessibilityRole="button"
      accessibilityLabel={item.title}>
      <Image
        source={item.image}
        style={styles.image}
        resizeMode="cover"
      />
      <Pressable
        onPress={() => onFavoritePress?.(item)}
        hitSlop={6}
        style={({ pressed }) => [
          styles.favoriteButton,
          pressed && styles.favoritePressed,
        ]}
        accessibilityLabel="Favorite item">
        <Ionicons
          name={item.isFavorite ? 'heart' : 'heart-outline'}
          size={14}
          color={item.isFavorite ? Colors.favorite : '#FFFFFF'}
        />
      </Pressable>
    </Pressable>
  );
};

const styles = StyleSheet.create({
  cardContainer: {
    width: 84,
    height: 84,
    borderRadius: Radius.md,
    overflow: 'hidden',
    backgroundColor: '#F3EFE7',
    borderWidth: 1,
    borderColor: Colors.border,
    position: 'relative',
  },
  cardPressed: {
    opacity: 0.85,
    transform: [{ scale: 0.96 }],
  },
  image: {
    width: '100%',
    height: '100%',
  },
  favoriteButton: {
    position: 'absolute',
    top: 5,
    right: 5,
    width: 22,
    height: 22,
    borderRadius: Radius.full,
    backgroundColor: 'rgba(0, 0, 0, 0.28)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  favoritePressed: {
    transform: [{ scale: 0.9 }],
  },
});
