import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '@/theme/colors';
import { Typography } from '@/theme/typography';
import { Radius } from '@/theme/radius';
import { Spacing } from '@/theme/spacing';

interface ItemActionButtonsProps {
  onRequestSwap: () => void;
  onMessage: () => void;
  disabled?: boolean;
}

export const ItemActionButtons: React.FC<ItemActionButtonsProps> = ({
  onRequestSwap,
  onMessage,
  disabled = false,
}) => {
  const insets = useSafeAreaInsets();
  const bottomPadding = Math.max(insets.bottom, Spacing.md);

  return (
    <View style={[styles.container, { paddingBottom: bottomPadding }]}>
      <TouchableOpacity
        onPress={onMessage}
        disabled={disabled}
        style={styles.secondaryButton}
        activeOpacity={0.85}
        accessibilityRole="button"
        accessibilityLabel="Message owner"
      >
        <Ionicons name="chatbubble-outline" size={18} color="#2D4A3E" />
        <Text style={styles.secondaryButtonText}>Message</Text>
      </TouchableOpacity>

      <TouchableOpacity
        onPress={onRequestSwap}
        disabled={disabled}
        style={[styles.primaryButton, disabled && styles.buttonDisabled]}
        activeOpacity={0.85}
        accessibilityRole="button"
        accessibilityLabel="Request to swap"
      >
        <Ionicons name="repeat" size={18} color="#FFFFFF" />
        <Text style={styles.primaryButtonText}>Request to Swap</Text>
      </TouchableOpacity>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.sm + 2,
    backgroundColor: Colors.background,
    gap: Spacing.sm + 2,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: Colors.borderLight,
  },
  secondaryButton: {
    flex: 1,
    height: 50,
    borderRadius: Radius.xxl,
    backgroundColor: Colors.background,
    borderWidth: 1.3,
    borderColor: '#D4CEBF',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  secondaryButtonText: {
    fontFamily: Typography.fontFamily.sans,
    fontSize: Typography.fontSize.base,
    fontWeight: '600',
    color: Colors.text,
  },
  primaryButton: {
    flex: 1.5,
    height: 50,
    borderRadius: Radius.xxl,
    backgroundColor: '#2D4A3E',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    shadowColor: '#2D4A3E',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.15,
    shadowRadius: 6,
    elevation: 3,
  },
  primaryButtonText: {
    fontFamily: Typography.fontFamily.sans,
    fontSize: Typography.fontSize.base,
    fontWeight: '700',
    color: '#FFFFFF',
    letterSpacing: 0.2,
  },
  buttonDisabled: {
    opacity: 0.55,
  },
});
