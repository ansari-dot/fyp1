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
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '@/theme/colors';
import { Radius } from '@/theme/radius';
import { Spacing } from '@/theme/spacing';
import { Typography } from '@/theme/typography';

export interface DialogButton {
  text: string;
  style?: 'default' | 'cancel' | 'destructive';
  onPress?: () => void | Promise<void>;
}

export type DialogTone = 'default' | 'success' | 'warning' | 'danger';

export interface CustomDialogProps {
  visible: boolean;
  title: string;
  message?: string;
  icon?: keyof typeof Ionicons.glyphMap;
  tone?: DialogTone;
  buttons?: DialogButton[];
  onClose: () => void;
}

export const CustomDialog: React.FC<CustomDialogProps> = ({
  visible,
  title,
  message,
  icon,
  tone = 'default',
  buttons,
  onClose,
}) => {
  const isDark = useColorScheme() === 'dark';
  const scaleAnim = useRef(new Animated.Value(0.94)).current;
  const fadeAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (visible) {
      Animated.parallel([
        Animated.timing(fadeAnim, {
          toValue: 1,
          duration: 160,
          useNativeDriver: true,
        }),
        Animated.spring(scaleAnim, {
          toValue: 1,
          damping: 20,
          stiffness: 260,
          useNativeDriver: true,
        }),
      ]).start();
    } else {
      fadeAnim.setValue(0);
      scaleAnim.setValue(0.94);
    }
  }, [fadeAnim, scaleAnim, visible]);

  const resolvedButtons: DialogButton[] =
    buttons && buttons.length > 0 ? buttons : [{ text: 'OK', style: 'default' }];

  const cardBg = isDark ? '#1C1B19' : Colors.card;
  const subtleBg = isDark ? '#262421' : Colors.cardSubtle;
  const textColor = isDark ? '#F5F3EE' : Colors.text;
  const mutedColor = isDark ? '#A8A29E' : Colors.textSecondary;

  const toneConfig = {
    default: { icon: icon || 'information-circle-outline', color: Colors.primary, bg: Colors.primaryLight },
    success: { icon: icon || 'checkmark-circle-outline', color: '#16A34A', bg: '#DCFCE7' },
    warning: { icon: icon || 'alert-circle-outline', color: Colors.accent, bg: Colors.accentLight },
    danger: { icon: icon || 'warning-outline', color: '#DC2626', bg: '#FEE2E2' },
  }[tone];

  const isVerticalStack = resolvedButtons.length > 2;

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
                styles.dialogCard,
                {
                  backgroundColor: cardBg,
                  transform: [{ scale: scaleAnim }],
                },
              ]}
            >
              <View style={[styles.iconWrap, { backgroundColor: toneConfig.bg }]}>
                <Ionicons name={toneConfig.icon} size={24} color={toneConfig.color} />
              </View>

              <Text style={[styles.title, { color: textColor }]}>{title}</Text>
              {message ? (
                <Text style={[styles.message, { color: mutedColor }]}>{message}</Text>
              ) : null}

              <View style={[styles.actionsRow, isVerticalStack && styles.actionsCol]}>
                {resolvedButtons.map((btn, idx) => {
                  const isCancel = btn.style === 'cancel';
                  const isDestructive = btn.style === 'destructive';
                  return (
                    <TouchableOpacity
                      key={`${btn.text}-${idx}`}
                      style={[
                        styles.btn,
                        !isVerticalStack && styles.btnFlex,
                        isCancel
                          ? { backgroundColor: subtleBg }
                          : isDestructive
                            ? { backgroundColor: '#DC2626' }
                            : { backgroundColor: Colors.primary },
                      ]}
                      onPress={() => {
                        onClose();
                        void btn.onPress?.();
                      }}
                      activeOpacity={0.82}
                      accessibilityRole="button"
                      accessibilityLabel={btn.text}
                    >
                      <Text
                        style={[
                          styles.btnText,
                          isCancel ? { color: textColor } : { color: Colors.textLight },
                        ]}
                      >
                        {btn.text}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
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
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.xl,
  },
  dialogCard: {
    width: '100%',
    maxWidth: 360,
    borderRadius: Radius.xxl,
    padding: Spacing.xl,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.18,
    shadowRadius: 24,
    elevation: 20,
  },
  iconWrap: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.md,
  },
  title: {
    fontFamily: Typography.fontFamily.brand,
    fontSize: Typography.fontSize.lg,
    fontWeight: Typography.fontWeight.bold,
    textAlign: 'center',
  },
  message: {
    fontFamily: Typography.fontFamily.sans,
    fontSize: Typography.fontSize.sm,
    lineHeight: 20,
    textAlign: 'center',
    marginTop: Spacing.xs,
  },
  actionsRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
    marginTop: Spacing.xl,
    width: '100%',
  },
  actionsCol: {
    flexDirection: 'column',
  },
  btn: {
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.lg,
    borderRadius: Radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnFlex: {
    flex: 1,
  },
  btnText: {
    fontFamily: Typography.fontFamily.sans,
    fontSize: Typography.fontSize.sm,
    fontWeight: Typography.fontWeight.bold,
  },
});
