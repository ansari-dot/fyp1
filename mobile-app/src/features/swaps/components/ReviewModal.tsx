import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  TouchableWithoutFeedback,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { StarRating } from '@/components/StarRating';
import { SwapItem } from '../types/swaps.types';
import { Colors } from '@/theme/colors';
import { Radius } from '@/theme/radius';
import { Spacing } from '@/theme/spacing';
import { Typography } from '@/theme/typography';

interface ReviewModalProps {
  visible: boolean;
  swap: SwapItem | null;
  isSubmitting: boolean;
  errorMessage?: string | null;
  onClose: () => void;
  onSubmit: (rating: number, comment: string) => void;
}

const RATING_LABELS: Record<number, string> = {
  1: 'Poor experience',
  2: 'Below expectations',
  3: 'Okay swap',
  4: 'Great swap',
  5: 'Outstanding swap!',
};

export const ReviewModal: React.FC<ReviewModalProps> = ({
  visible,
  swap,
  isSubmitting,
  errorMessage,
  onClose,
  onSubmit,
}) => {
  const insets = useSafeAreaInsets();
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    if (visible) {
      setRating(5);
      setComment('');
      setLocalError(null);
    }
  }, [visible, swap?.id]);

  if (!swap) return null;

  const handlePublish = () => {
    if (isSubmitting) return;
    if (rating < 1 || rating > 5) {
      setLocalError('Please select a rating between 1 and 5 stars.');
      return;
    }
    setLocalError(null);
    onSubmit(rating, comment.trim());
  };

  const displayError = localError || errorMessage;

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.keyboardWrap}
      >
        <TouchableWithoutFeedback
          onPress={() => {
            Keyboard.dismiss();
            if (!isSubmitting) onClose();
          }}
        >
          <View style={styles.overlay}>
            <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
              <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, Spacing.lg) }]}>
                <View style={styles.handleRow}>
                  <View style={styles.handle} />
                </View>

                <View style={styles.header}>
                  <Text style={styles.title}>Leave a Review</Text>
                  <TouchableOpacity
                    onPress={onClose}
                    disabled={isSubmitting}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  >
                    <Ionicons name="close" size={24} color={Colors.text} />
                  </TouchableOpacity>
                </View>

                <ScrollView
                  ref={scrollRef}
                  showsVerticalScrollIndicator={false}
                  keyboardShouldPersistTaps="handled"
                  keyboardDismissMode="interactive"
                >
                  <View style={styles.contextBox}>
                    <Text style={styles.contextText}>
                      How was your swap experience with{' '}
                      <Text style={styles.contextBold}>{swap.senderName}</Text>?
                    </Text>
                    <Text style={styles.swapPair} numberOfLines={2}>
                      {swap.myItem.title} ↔ {swap.theirItem.title}
                    </Text>
                  </View>

                  <View style={styles.starsSection}>
                    <StarRating value={rating} onChange={setRating} size={34} />
                    <Text style={styles.ratingHint}>{RATING_LABELS[rating] || ''}</Text>
                  </View>

                  <View style={styles.commentSection}>
                    <Text style={styles.label}>Your Comment (Optional)</Text>
                    <TextInput
                      style={styles.textInput}
                      placeholder="Was the item condition accurate? Was communication clear?"
                      placeholderTextColor={Colors.textMuted}
                      value={comment}
                      onChangeText={setComment}
                      onFocus={() => {
                        setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 140);
                      }}
                      multiline
                      maxLength={500}
                      editable={!isSubmitting}
                    />
                    <Text style={styles.counter}>{comment.length}/500</Text>
                  </View>

                  {!!displayError && (
                    <View style={styles.errorBox}>
                      <Ionicons name="alert-circle" size={16} color="#B91C1C" />
                      <Text style={styles.errorText}>{displayError}</Text>
                    </View>
                  )}
                </ScrollView>

                <TouchableOpacity
                  style={[styles.submitBtn, isSubmitting && styles.submitBtnDisabled]}
                  onPress={handlePublish}
                  disabled={isSubmitting}
                  activeOpacity={0.85}
                >
                  {isSubmitting ? (
                    <ActivityIndicator size="small" color={Colors.textLight} />
                  ) : (
                    <Text style={styles.submitBtnText}>Publish Review</Text>
                  )}
                </TouchableOpacity>
              </View>
            </TouchableWithoutFeedback>
          </View>
        </TouchableWithoutFeedback>
      </KeyboardAvoidingView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  keyboardWrap: { flex: 1 },
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: Colors.background,
    borderTopLeftRadius: Radius.xxl,
    borderTopRightRadius: Radius.xxl,
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.sm,
    maxHeight: '85%',
  },
  handleRow: {
    alignItems: 'center',
    paddingVertical: 8,
  },
  handle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#D6D0C4',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: Spacing.md,
  },
  title: {
    fontFamily: Typography.fontFamily.brand,
    fontSize: Typography.fontSize.xl,
    fontWeight: Typography.fontWeight.bold,
    color: Colors.text,
  },
  contextBox: {
    backgroundColor: Colors.card,
    borderRadius: Radius.lg,
    padding: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.borderLight,
    alignItems: 'center',
  },
  contextText: {
    fontSize: Typography.fontSize.sm,
    color: Colors.textSecondary,
    textAlign: 'center',
  },
  contextBold: {
    fontWeight: Typography.fontWeight.bold,
    color: Colors.text,
  },
  swapPair: {
    fontSize: Typography.fontSize.xs,
    color: Colors.primary,
    fontWeight: Typography.fontWeight.semiBold,
    marginTop: 4,
    textAlign: 'center',
  },
  starsSection: {
    alignItems: 'center',
    paddingVertical: Spacing.lg,
  },
  ratingHint: {
    marginTop: Spacing.sm,
    fontSize: Typography.fontSize.sm,
    fontWeight: Typography.fontWeight.semiBold,
    color: Colors.accent,
  },
  commentSection: {
    marginBottom: Spacing.md,
  },
  label: {
    fontSize: Typography.fontSize.xs,
    fontWeight: Typography.fontWeight.bold,
    color: Colors.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    marginBottom: Spacing.xs,
  },
  textInput: {
    minHeight: 100,
    maxHeight: 180,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.card,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm + 2,
    fontFamily: Typography.fontFamily.sans,
    fontSize: Typography.fontSize.sm,
    lineHeight: 20,
    color: Colors.text,
    textAlignVertical: 'top',
  },
  counter: {
    fontSize: 11,
    color: Colors.textMuted,
    textAlign: 'right',
    marginTop: 4,
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    padding: Spacing.sm + 2,
    borderRadius: Radius.md,
    backgroundColor: '#FEF2F2',
    marginBottom: Spacing.md,
  },
  errorText: {
    flex: 1,
    fontSize: Typography.fontSize.xs,
    color: '#B91C1C',
  },
  submitBtn: {
    height: 50,
    borderRadius: Radius.full,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: Spacing.xs,
  },
  submitBtnDisabled: {
    opacity: 0.65,
  },
  submitBtnText: {
    fontSize: Typography.fontSize.base,
    fontWeight: Typography.fontWeight.bold,
    color: Colors.textLight,
  },
});
