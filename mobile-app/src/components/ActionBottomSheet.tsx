import React, { useEffect, useRef } from 'react';
import {
  Animated,
  Modal,
  StyleSheet,
  Text,
  TouchableOpacity,
  TouchableWithoutFeedback,
  useColorScheme,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '@/theme/colors';
import { Radius } from '@/theme/radius';
import { Spacing } from '@/theme/spacing';
import { Typography } from '@/theme/typography';

export interface ActionSheetOption {
  id?: string;
  label: string;
  subtitle?: string;
  icon?: keyof typeof Ionicons.glyphMap;
  destructive?: boolean;
  disabled?: boolean;
  onPress: () => void | Promise<void>;
}

export interface ActionBottomSheetProps {
  visible: boolean;
  title?: string;
  subtitle?: string;
  options: ActionSheetOption[];
  cancelLabel?: string;
  onClose: () => void;
}

export const ActionBottomSheet: React.FC<ActionBottomSheetProps> = ({
  visible,
  title,
  subtitle,
  options,
  cancelLabel = 'Cancel',
  onClose,
}) => {
  const insets = useSafeAreaInsets();
  const isDark = useColorScheme() === 'dark';
  const slideAnim = useRef(new Animated.Value(280)).current;
  const fadeAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (visible) {
      Animated.parallel([
        Animated.timing(fadeAnim, {
          toValue: 1,
          duration: 180,
          useNativeDriver: true,
        }),
        Animated.spring(slideAnim, {
          toValue: 0,
          damping: 22,
          stiffness: 240,
          useNativeDriver: true,
        }),
      ]).start();
    } else {
      fadeAnim.setValue(0);
      slideAnim.setValue(280);
    }
  }, [fadeAnim, slideAnim, visible]);

  const surfaceBg = isDark ? '#1C1B19' : Colors.card;
  const subtleBg = isDark ? '#262421' : Colors.cardSubtle;
  const textColor = isDark ? '#F5F3EE' : Colors.text;
  const mutedColor = isDark ? '#A8A29E' : Colors.textSecondary;
  const borderColor = isDark ? 'rgba(255,255,255,0.08)' : Colors.borderLight;
  const destructiveColor = '#DC2626';

  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <TouchableWithoutFeedback onPress={onClose}>
        <Animated.View style={[styles.backdrop, { opacity: fadeAnim }]}>
          <TouchableWithoutFeedback>
            <Animated.View
              style={[
                styles.sheet,
                {
                  backgroundColor: surfaceBg,
                  paddingBottom: Math.max(insets.bottom, Spacing.lg),
                  transform: [{ translateY: slideAnim }],
                },
              ]}
            >
              <View style={[styles.handle, { backgroundColor: borderColor }]} />

              {(title || subtitle) && (
                <View style={[styles.header, { borderBottomColor: borderColor }]}>
                  {title ? (
                    <Text style={[styles.title, { color: textColor }]} numberOfLines={2}>
                      {title}
                    </Text>
                  ) : null}
                  {subtitle ? (
                    <Text style={[styles.subtitle, { color: mutedColor }]} numberOfLines={2}>
                      {subtitle}
                    </Text>
                  ) : null}
                </View>
              )}

              <View style={styles.optionsWrap}>
                {options.map((opt, idx) => {
                  const color = opt.destructive
                    ? destructiveColor
                    : opt.disabled
                      ? mutedColor
                      : textColor;
                  const iconBg = opt.destructive
                    ? isDark
                      ? 'rgba(220,38,38,0.16)'
                      : '#FEF2F2'
                    : subtleBg;

                  return (
                    <TouchableOpacity
                      key={opt.id || `${opt.label}-${idx}`}
                      style={[
                        styles.optionRow,
                        idx < options.length - 1 && {
                          borderBottomWidth: StyleSheet.hairlineWidth,
                          borderBottomColor: borderColor,
                        },
                        opt.disabled && styles.optionDisabled,
                      ]}
                      onPress={() => {
                        if (opt.disabled) return;
                        onClose();
                        void opt.onPress();
                      }}
                      disabled={opt.disabled}
                      activeOpacity={0.75}
                      accessibilityRole="button"
                      accessibilityLabel={opt.label}
                    >
                      {opt.icon && (
                        <View style={[styles.iconBadge, { backgroundColor: iconBg }]}>
                          <Ionicons
                            name={opt.icon}
                            size={18}
                            color={opt.destructive ? destructiveColor : Colors.primary}
                          />
                        </View>
                      )}
                      <View style={styles.optionTextWrap}>
                        <Text style={[styles.optionLabel, { color }]}>{opt.label}</Text>
                        {opt.subtitle ? (
                          <Text style={[styles.optionSubtitle, { color: mutedColor }]}>
                            {opt.subtitle}
                          </Text>
                        ) : null}
                      </View>
                      <Ionicons
                        name="chevron-forward"
                        size={16}
                        color={opt.destructive ? destructiveColor : mutedColor}
                      />
                    </TouchableOpacity>
                  );
                })}
              </View>

              <TouchableOpacity
                style={[styles.cancelBtn, { backgroundColor: subtleBg }]}
                onPress={onClose}
                activeOpacity={0.8}
                accessibilityRole="button"
                accessibilityLabel={cancelLabel}
              >
                <Text style={[styles.cancelText, { color: textColor }]}>{cancelLabel}</Text>
              </TouchableOpacity>
            </Animated.View>
          </TouchableWithoutFeedback>
        </Animated.View>
      </TouchableWithoutFeedback>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.48)',
    justifyContent: 'flex-end',
  },
  sheet: {
    borderTopLeftRadius: Radius.xxl,
    borderTopRightRadius: Radius.xxl,
    paddingTop: Spacing.sm,
    paddingHorizontal: Spacing.lg,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.12,
    shadowRadius: 16,
    elevation: 16,
  },
  handle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    alignSelf: 'center',
    marginBottom: Spacing.md,
  },
  header: {
    paddingBottom: Spacing.md,
    marginBottom: Spacing.xs,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  title: {
    fontFamily: Typography.fontFamily.brand,
    fontSize: Typography.fontSize.md,
    fontWeight: Typography.fontWeight.bold,
  },
  subtitle: {
    fontFamily: Typography.fontFamily.sans,
    fontSize: Typography.fontSize.xs,
    marginTop: 3,
    lineHeight: 18,
  },
  optionsWrap: {
    marginVertical: Spacing.xs,
  },
  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: Spacing.md,
    gap: Spacing.md,
  },
  optionDisabled: {
    opacity: 0.45,
  },
  iconBadge: {
    width: 36,
    height: 36,
    borderRadius: Radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  optionTextWrap: {
    flex: 1,
  },
  optionLabel: {
    fontFamily: Typography.fontFamily.sans,
    fontSize: Typography.fontSize.base,
    fontWeight: Typography.fontWeight.semiBold,
  },
  optionSubtitle: {
    fontFamily: Typography.fontFamily.sans,
    fontSize: Typography.fontSize.xs,
    marginTop: 2,
  },
  cancelBtn: {
    marginTop: Spacing.sm,
    paddingVertical: Spacing.md,
    borderRadius: Radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelText: {
    fontFamily: Typography.fontFamily.sans,
    fontSize: Typography.fontSize.sm,
    fontWeight: Typography.fontWeight.bold,
  },
});
