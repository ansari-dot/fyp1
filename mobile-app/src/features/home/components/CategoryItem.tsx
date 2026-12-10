import React from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { MaterialCommunityIcons, Ionicons } from '@expo/vector-icons';
import { Colors, Radius, Spacing, Typography } from '@/theme';
import { Category, CategoryIconType } from '../types';

interface CategoryItemProps {
  category: Category;
  isSelected?: boolean;
  onPress?: (category: Category) => void;
}

export const CategoryItem: React.FC<CategoryItemProps> = ({
  category,
  isSelected = false,
  onPress,
}) => {
  const renderIcon = (type: CategoryIconType) => {
    const iconColor = isSelected ? Colors.primary : Colors.text;
    const size = 22;

    switch (type) {
      case 'dress':
        return <MaterialCommunityIcons name="hanger" size={size} color={iconColor} />;
      case 'shirt':
        return <Ionicons name="shirt-outline" size={size} color={iconColor} />;
      case 'shoes':
        return <MaterialCommunityIcons name="shoe-sneaker" size={size} color={iconColor} />;
      case 'bag':
        return <Ionicons name="bag-handle-outline" size={size} color={iconColor} />;
      case 'hanger':
        return <MaterialCommunityIcons name="tag-outline" size={size} color={iconColor} />;
      default:
        return <Ionicons name="pricetag-outline" size={size} color={iconColor} />;
    }
  };

  return (
    <Pressable
      onPress={() => onPress?.(category)}
      style={({ pressed }) => [
        styles.container,
        pressed && styles.pressed,
      ]}
      accessibilityRole="button"
      accessibilityLabel={`Category ${category.name}`}>
      <View
        style={[
          styles.iconContainer,
          isSelected && styles.iconContainerSelected,
        ]}>
        {renderIcon(category.iconType)}
      </View>
      <Text
        style={[
          styles.label,
          isSelected && styles.labelSelected,
        ]}>
        {category.name}
      </Text>
    </Pressable>
  );
};

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    gap: Spacing.xs + 2,
    width: 64,
  },
  iconContainer: {
    width: 52,
    height: 52,
    borderRadius: Radius.full,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.03,
    shadowRadius: 2,
    elevation: 1,
  },
  iconContainerSelected: {
    borderColor: Colors.primary,
    backgroundColor: Colors.primaryLight,
  },
  label: {
    fontSize: Typography.fontSize.xs,
    color: Colors.textSecondary,
    fontWeight: '500',
    textAlign: 'center',
  },
  labelSelected: {
    color: Colors.primary,
    fontWeight: '600',
  },
  pressed: {
    opacity: 0.7,
    transform: [{ scale: 0.96 }],
  },
});
