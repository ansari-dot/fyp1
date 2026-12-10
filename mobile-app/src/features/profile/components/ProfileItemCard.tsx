import React from 'react';
import {
  Dimensions,
  Image,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { ProfileItem } from '../types/profile.types';
import { Colors } from '@/theme/colors';
import { Typography } from '@/theme/typography';
import { Radius } from '@/theme/radius';
import { Spacing } from '@/theme/spacing';

const { width: SCREEN_WIDTH } = Dimensions.get('window');
const CARD_GAP = 12;
const PADDING = Spacing.xl * 2;
const CARD_WIDTH = (SCREEN_WIDTH - PADDING - CARD_GAP) / 2;

interface ProfileItemCardProps {
  item: ProfileItem;
  onPress: (item: ProfileItem) => void;
}

export const ProfileItemCard: React.FC<ProfileItemCardProps> = ({
  item,
  onPress,
}) => {
  return (
    <TouchableOpacity
      style={styles.container}
      onPress={() => onPress(item)}
      activeOpacity={0.85}
      accessibilityRole="button"
      accessibilityLabel={`${item.title}, ${item.size}, ${item.condition}`}
    >
      {/* Product Image */}
      <View style={styles.imageContainer}>
        <Image source={item.image} style={styles.image} resizeMode="cover" />
      </View>

      {/* Info Section */}
      <View style={styles.info}>
        <Text style={styles.title} numberOfLines={1}>
          {item.title}
        </Text>
        <Text style={styles.subtitle} numberOfLines={1}>
          {item.size} • {item.condition}
        </Text>

        <View style={styles.swapsRow}>
          <Ionicons
            name="repeat"
            size={13}
            color={Colors.primary}
            style={styles.repeatIcon}
          />
          <Text style={styles.swapsText}>{item.swapsCount} swaps</Text>
        </View>
      </View>
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  container: {
    width: CARD_WIDTH,
    backgroundColor: Colors.card,
    borderRadius: Radius.lg,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: Colors.borderLight,
    marginBottom: CARD_GAP,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 1,
  },
  imageContainer: {
    width: '100%',
    height: 146,
    backgroundColor: Colors.cardSubtle,
    overflow: 'hidden',
  },
  image: {
    width: '100%',
    height: '100%',
  },
  info: {
    padding: Spacing.sm + 2,
  },
  title: {
    fontFamily: Typography.fontFamily.sans,
    fontSize: Typography.fontSize.sm + 1,
    fontWeight: Typography.fontWeight.semiBold,
    color: Colors.text,
    marginBottom: 2,
  },
  subtitle: {
    fontFamily: Typography.fontFamily.sans,
    fontSize: Typography.fontSize.xs,
    color: Colors.textSecondary,
    marginBottom: 4,
  },
  swapsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 2,
  },
  repeatIcon: {
    marginRight: 4,
  },
  swapsText: {
    fontFamily: Typography.fontFamily.sans,
    fontSize: Typography.fontSize.xs,
    fontWeight: Typography.fontWeight.semiBold,
    color: Colors.primary,
  },
});
