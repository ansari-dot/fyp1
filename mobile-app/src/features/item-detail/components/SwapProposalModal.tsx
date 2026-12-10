import React, { useRef } from 'react';
import {
  ActivityIndicator,
  Dimensions,
  Image,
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
import { Colors } from '@/theme/colors';
import { Typography } from '@/theme/typography';
import { Radius } from '@/theme/radius';
import { Spacing } from '@/theme/spacing';
import { ItemDetailModel, MySwapOfferItem } from '../types/item-detail.types';

const { height: SCREEN_HEIGHT } = Dimensions.get('window');

interface SwapProposalModalProps {
  visible: boolean;
  item: ItemDetailModel;
  myPieces: MySwapOfferItem[];
  selectedOfferId: string | null;
  onSelectOffer: (id: string) => void;
  note: string;
  onChangeNote: (text: string) => void;
  onSubmit: () => void;
  onClose: () => void;
  isSubmitting: boolean;
}

export const SwapProposalModal: React.FC<SwapProposalModalProps> = ({
  visible,
  item,
  myPieces,
  selectedOfferId,
  onSelectOffer,
  note,
  onChangeNote,
  onSubmit,
  onClose,
  isSubmitting,
}) => {
  const insets = useSafeAreaInsets();
  const bottomPadding = Math.max(insets.bottom, Spacing.lg);
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.keyboardWrap}
      >
        <TouchableWithoutFeedback
          onPress={() => {
            Keyboard.dismiss();
            onClose();
          }}
        >
          <View style={styles.overlay}>
            <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
              <View style={[styles.sheet, { paddingBottom: bottomPadding }]}>
              {/* Drag Handle Bar */}
              <View style={styles.handleContainer}>
                <View style={styles.handle} />
              </View>

              {/* Header */}
              <View style={styles.header}>
                <Text style={styles.title}>Propose a Swap</Text>
                <TouchableOpacity onPress={onClose} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                  <Ionicons name="close" size={24} color={Colors.text} />
                </TouchableOpacity>
              </View>

              <ScrollView
                ref={scrollRef}
                showsVerticalScrollIndicator={false}
                style={styles.scroll}
                keyboardShouldPersistTaps="handled"
                keyboardDismissMode="interactive"
              >
                {/* Desired Target Item Box */}
                <View style={styles.targetCard}>
                  <Image source={item.images[0]} style={styles.targetImage} resizeMode="cover" />
                  <View style={styles.targetInfo}>
                    <Text style={styles.targetTag}>You Want</Text>
                    <Text style={styles.targetTitle} numberOfLines={1}>
                      {item.title}
                    </Text>
                    <Text style={styles.targetMeta}>
                      {item.size} • {item.condition} • {item.owner.name}
                    </Text>
                  </View>
                </View>

                {/* Offer One of Your Pieces */}
                <View style={styles.section}>
                  <Text style={styles.sectionTitle}>Offer One of Your Pieces</Text>
                  <Text style={styles.sectionSubtitle}>
                    Select a garment from your closet to trade
                  </Text>

                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.piecesRow}
                  >
                    {myPieces.map((piece) => {
                      const isSelected = selectedOfferId === piece.id;
                      return (
                        <TouchableOpacity
                          key={piece.id}
                          onPress={() => onSelectOffer(piece.id)}
                          style={[styles.pieceCard, isSelected && styles.pieceCardSelected]}
                          activeOpacity={0.8}
                        >
                          <Image source={piece.image} style={styles.pieceImage} resizeMode="cover" />
                          <View style={styles.pieceInfo}>
                            <Text style={styles.pieceTitle} numberOfLines={1}>
                              {piece.title}
                            </Text>
                            <Text style={styles.pieceMeta}>
                              {piece.size} • {piece.condition}
                            </Text>
                          </View>
                          {isSelected && (
                            <View style={styles.checkBadge}>
                              <Ionicons name="checkmark" size={14} color="#FFFFFF" />
                            </View>
                          )}
                        </TouchableOpacity>
                      );
                    })}
                  </ScrollView>
                </View>

                {/* Optional Note */}
                <View style={styles.section}>
                  <Text style={styles.sectionTitle}>Add a Note (Optional)</Text>
                  <TextInput
                    style={styles.textInput}
                    placeholder={`Hi ${item.owner.name.split(' ')[0]} — I'd love to swap for this piece because...`}
                    placeholderTextColor={Colors.textMuted}
                    value={note}
                    onChangeText={onChangeNote}
                    onFocus={() => {
                      setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 140);
                    }}
                    multiline
                    maxLength={500}
                  />
                  <Text style={styles.counter}>{note.length}/500</Text>
                </View>
              </ScrollView>

              {/* Submit Button */}
              <TouchableOpacity
                onPress={onSubmit}
                disabled={!selectedOfferId || isSubmitting}
                style={[
                  styles.submitButton,
                  (!selectedOfferId || isSubmitting) && styles.submitButtonDisabled,
                ]}
                activeOpacity={0.85}
              >
                {isSubmitting ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Text style={styles.submitButtonText}>Send Swap Request</Text>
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
  keyboardWrap: {
    flex: 1,
  },
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
    justifyContent: 'flex-end',
  },
  sheet: {
    maxHeight: SCREEN_HEIGHT * 0.82,
    backgroundColor: Colors.background,
    borderTopLeftRadius: Radius.xxl,
    borderTopRightRadius: Radius.xxl,
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.sm,
  },
  handleContainer: {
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
    paddingBottom: Spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Colors.borderLight,
  },
  title: {
    fontFamily: Typography.fontFamily.brand,
    fontSize: Typography.fontSize.lg,
    fontWeight: Typography.fontWeight.bold,
    color: Colors.text,
  },
  scroll: {
    marginTop: Spacing.md,
  },
  targetCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F3EFE8',
    borderRadius: Radius.lg,
    padding: Spacing.md,
    gap: Spacing.md,
  },
  targetImage: {
    width: 60,
    height: 60,
    borderRadius: Radius.md,
    backgroundColor: '#EDE8E0',
  },
  targetInfo: {
    flex: 1,
  },
  targetTag: {
    fontFamily: Typography.fontFamily.sans,
    fontSize: 10,
    fontWeight: '700',
    color: '#2D4A3E',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  targetTitle: {
    fontFamily: Typography.fontFamily.sans,
    fontSize: Typography.fontSize.base,
    fontWeight: Typography.fontWeight.bold,
    color: Colors.text,
    marginTop: 2,
  },
  targetMeta: {
    fontFamily: Typography.fontFamily.sans,
    fontSize: Typography.fontSize.xs,
    color: Colors.textMuted,
    marginTop: 2,
  },
  section: {
    marginTop: Spacing.lg,
  },
  sectionTitle: {
    fontFamily: Typography.fontFamily.sans,
    fontSize: Typography.fontSize.sm,
    fontWeight: Typography.fontWeight.bold,
    color: Colors.text,
  },
  sectionSubtitle: {
    fontFamily: Typography.fontFamily.sans,
    fontSize: Typography.fontSize.xs,
    color: Colors.textMuted,
    marginTop: 2,
    marginBottom: Spacing.sm,
  },
  piecesRow: {
    gap: 12,
    paddingVertical: 4,
  },
  pieceCard: {
    width: 125,
    borderRadius: Radius.md,
    borderWidth: 1.5,
    borderColor: '#E2DCD2',
    backgroundColor: Colors.card,
    overflow: 'hidden',
    position: 'relative',
  },
  pieceCardSelected: {
    borderColor: '#2D4A3E',
    borderWidth: 2,
  },
  pieceImage: {
    width: '100%',
    height: 100,
    backgroundColor: '#EDE8E0',
  },
  pieceInfo: {
    padding: 8,
  },
  pieceTitle: {
    fontFamily: Typography.fontFamily.sans,
    fontSize: Typography.fontSize.xs,
    fontWeight: '700',
    color: Colors.text,
  },
  pieceMeta: {
    fontFamily: Typography.fontFamily.sans,
    fontSize: 10,
    color: Colors.textMuted,
    marginTop: 2,
  },
  checkBadge: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#2D4A3E',
    alignItems: 'center',
    justifyContent: 'center',
  },
  textInput: {
    minHeight: 96,
    maxHeight: 180,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: '#E2DCD2',
    backgroundColor: '#F9F7F3',
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm + 2,
    fontFamily: Typography.fontFamily.sans,
    fontSize: Typography.fontSize.sm,
    lineHeight: 20,
    color: Colors.text,
    textAlignVertical: 'top',
    marginTop: Spacing.xs,
  },
  counter: {
    fontFamily: Typography.fontFamily.sans,
    fontSize: 10,
    color: Colors.textMuted,
    textAlign: 'right',
    marginTop: 4,
  },
  submitButton: {
    height: 50,
    borderRadius: Radius.xxl,
    backgroundColor: '#2D4A3E',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: Spacing.md,
  },
  submitButtonDisabled: {
    backgroundColor: '#8E9E95',
    opacity: 0.7,
  },
  submitButtonText: {
    fontFamily: Typography.fontFamily.sans,
    fontSize: Typography.fontSize.base,
    fontWeight: '700',
    color: '#FFFFFF',
  },
});
