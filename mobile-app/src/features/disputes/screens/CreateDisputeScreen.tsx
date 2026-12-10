import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import * as ImagePicker from 'expo-image-picker';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAuthStore } from '@/features/auth/store/auth.store';
import { SwapsService } from '@/features/swaps/services/swaps.service';
import { SwapItem } from '@/features/swaps/types/swaps.types';
import { Colors } from '@/theme/colors';
import { Typography } from '@/theme/typography';
import { Radius } from '@/theme/radius';
import { Spacing } from '@/theme/spacing';
import { CustomDropdown } from '@/components/CustomDropdown';
import { DISPUTE_REASON_OPTIONS } from '../constants/disputes.constants';
import { DisputesService } from '../services/disputes.service';
import { DisputeReason, PickedEvidencePhoto } from '../types/disputes.types';

export const CreateDisputeScreen: React.FC = () => {
  const router = useRouter();
  const authUser = useAuthStore((s) => s.user);
  const params = useLocalSearchParams<{ swapId?: string }>();
  const swapIdParam = params.swapId ? Number(params.swapId) : 0;

  const [swap, setSwap] = useState<SwapItem | null>(null);
  const [isLoadingSwap, setIsLoadingSwap] = useState(Boolean(swapIdParam));
  const [reason, setReason] = useState<DisputeReason | null>(null);
  const [description, setDescription] = useState('');
  const [photos, setPhotos] = useState<PickedEvidencePhoto[]>([]);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!authUser?.id || !swapIdParam) {
      setIsLoadingSwap(false);
      return;
    }
    SwapsService.getSwaps(authUser.id, 'all')
      .then((all) => {
        const match = all.find((s) => Number(s.id) === swapIdParam) || null;
        setSwap(match);
      })
      .catch(() => {})
      .finally(() => setIsLoadingSwap(false));
  }, [authUser?.id, swapIdParam]);

  const handleBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/disputes');
  };

  const pickPhotos = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('Permission Needed', 'Please allow photo access to attach dispute evidence.');
      return;
    }
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsMultipleSelection: true,
      selectionLimit: 5,
      quality: 0.8,
    });
    if (res.canceled || !res.assets) return;

    const picked: PickedEvidencePhoto[] = res.assets.slice(0, 5).map((asset, i) => {
      const name = asset.fileName || asset.uri.split('/').pop() || `dispute_${Date.now()}_${i}.jpg`;
      const type = asset.mimeType || (name.toLowerCase().endsWith('.png') ? 'image/png' : 'image/jpeg');
      return { uri: asset.uri, name, type };
    });
    setPhotos((prev) => [...prev, ...picked].slice(0, 5));
  };

  const handleSubmit = async () => {
    if (isSubmitting) return;
    setValidationError(null);

    if (!swapIdParam || swapIdParam < 1) {
      setValidationError('A valid swap request is required to file a dispute.');
      return;
    }
    if (!reason) {
      setValidationError('Please select a dispute category.');
      return;
    }
    if (description.trim().length < 10) {
      setValidationError('Please describe the issue in at least 10 characters.');
      return;
    }

    setIsSubmitting(true);
    try {
      const created = await DisputesService.createDispute({
        swapRequestId: swapIdParam,
        reason,
        description: description.trim(),
        photos,
      });
      Alert.alert(
        'Dispute Submitted',
        `Dispute #${created.id} has been opened. Our moderation team will review it shortly.`,
        [
          {
            text: 'View Dispute',
            onPress: () => router.replace({ pathname: '/dispute-detail', params: { id: created.id } }),
          },
        ]
      );
    } catch (err: any) {
      const msg = err?.message || 'Unable to submit dispute.';
      setValidationError(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <View style={styles.container}>
      <StatusBar style="dark" />
      <SafeAreaView edges={['top', 'bottom']} style={styles.safeArea}>
        <View style={styles.header}>
          <TouchableOpacity onPress={handleBack} style={styles.backBtn} disabled={isSubmitting}>
            <Ionicons name="arrow-back" size={22} color={Colors.text} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Open Dispute</Text>
          <View style={styles.placeholder} />
        </View>

        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.flexOne}
        >
          <ScrollView
            contentContainerStyle={styles.scrollContent}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="interactive"
            automaticallyAdjustKeyboardInsets
          >
            {/* Swap Context Card */}
            <View style={styles.card}>
              <Text style={styles.cardLabel}>Associated Swap #{swapIdParam || '-'}</Text>
              {isLoadingSwap ? (
                <ActivityIndicator size="small" color={Colors.primary} />
              ) : swap ? (
                <View>
                  <Text style={styles.swapTitle}>
                    {swap.myItem.title} ↔ {swap.theirItem.title}
                  </Text>
                  <Text style={styles.swapMeta}>
                    With {swap.senderName} • Status: {swap.status}
                  </Text>
                </View>
              ) : (
                <Text style={styles.swapMeta}>Swap Request #{swapIdParam}</Text>
              )}
            </View>

            {/* Reason Picker */}
            <CustomDropdown
              label="Issue Category *"
              placeholder="Select the reason for your dispute"
              modalTitle="Select Issue Category"
              options={DISPUTE_REASON_OPTIONS.map((opt) => ({
                label: opt.label,
                value: opt.value,
                subtitle: opt.hint,
                icon: 'alert-circle-outline' as const,
              }))}
              value={reason}
              onSelect={(val) => {
                setReason(val);
                setValidationError(null);
              }}
            />

            {/* Detailed Description */}
            <Text style={styles.sectionTitle}>Issue Description *</Text>
            <TextInput
              style={styles.textArea}
              multiline
              numberOfLines={5}
              placeholder="Explain what happened, condition discrepancies, or meetup/shipping details (min 10 characters)..."
              placeholderTextColor={Colors.textMuted}
              value={description}
              onChangeText={(txt) => {
                setDescription(txt);
                setValidationError(null);
              }}
              maxLength={5000}
              textAlignVertical="top"
            />

            {/* Evidence Photos */}
            <Text style={styles.sectionTitle}>Photo Evidence (Optional, up to 5)</Text>
            <TouchableOpacity style={styles.pickBtn} onPress={pickPhotos} disabled={isSubmitting}>
              <Ionicons name="images-outline" size={20} color={Colors.primary} />
              <Text style={styles.pickBtnText}>Attach Photos ({photos.length}/5)</Text>
            </TouchableOpacity>

            {photos.length > 0 && (
              <View style={styles.previewRow}>
                {photos.map((p, idx) => (
                  <View key={`${p.uri}-${idx}`} style={styles.previewWrap}>
                    <Image source={{ uri: p.uri }} style={styles.previewImg} />
                    <TouchableOpacity
                      style={styles.removeBadge}
                      onPress={() => setPhotos((prev) => prev.filter((_, i) => i !== idx))}
                    >
                      <Ionicons name="close" size={12} color="#FFF" />
                    </TouchableOpacity>
                  </View>
                ))}
              </View>
            )}

            {validationError && (
              <View style={styles.errorBox}>
                <Ionicons name="alert-circle" size={18} color="#B91C1C" />
                <Text style={styles.errorText}>{validationError}</Text>
              </View>
            )}
          </ScrollView>

          <View style={styles.footer}>
            <TouchableOpacity
              style={[styles.submitBtn, isSubmitting && styles.btnDisabled]}
              onPress={handleSubmit}
              disabled={isSubmitting}
            >
              {isSubmitting ? (
                <ActivityIndicator size="small" color={Colors.textLight} />
              ) : (
                <Text style={styles.submitBtnText}>Submit Dispute</Text>
              )}
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  safeArea: { flex: 1 },
  flexOne: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.xl,
    paddingVertical: Spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Colors.borderLight,
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: Colors.card,
    borderWidth: 1,
    borderColor: Colors.borderLight,
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerTitle: {
    fontFamily: Typography.fontFamily.brand,
    fontSize: Typography.fontSize.lg,
    fontWeight: Typography.fontWeight.bold,
    color: Colors.text,
  },
  placeholder: { width: 36 },
  scrollContent: { padding: Spacing.xl, paddingBottom: Spacing.xxxl },
  card: {
    backgroundColor: Colors.card,
    borderRadius: Radius.xl,
    padding: Spacing.lg,
    borderWidth: 1,
    borderColor: Colors.borderLight,
    marginBottom: Spacing.xl,
  },
  cardLabel: { fontSize: Typography.fontSize.xs, color: Colors.textMuted, marginBottom: 4 },
  swapTitle: { fontSize: Typography.fontSize.base, fontWeight: Typography.fontWeight.bold, color: Colors.text },
  swapMeta: { fontSize: Typography.fontSize.sm, color: Colors.textSecondary, marginTop: 2 },
  sectionTitle: {
    fontSize: Typography.fontSize.sm,
    fontWeight: Typography.fontWeight.bold,
    color: Colors.text,
    marginBottom: Spacing.sm,
    marginTop: Spacing.md,
  },
  reasonsList: { gap: Spacing.sm, marginBottom: Spacing.md },
  reasonCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    padding: Spacing.md,
    borderRadius: Radius.lg,
    backgroundColor: Colors.card,
    borderWidth: 1,
    borderColor: Colors.borderLight,
  },
  reasonCardSelected: {
    borderColor: Colors.primary,
    backgroundColor: '#F3F7F4',
  },
  reasonLabel: { fontSize: Typography.fontSize.base, fontWeight: Typography.fontWeight.semiBold, color: Colors.text },
  reasonLabelSelected: { color: Colors.primary },
  reasonHint: { fontSize: Typography.fontSize.xs, color: Colors.textSecondary, marginTop: 2 },
  textArea: {
    minHeight: 112,
    borderRadius: Radius.lg,
    backgroundColor: Colors.card,
    borderWidth: 1,
    borderColor: Colors.borderLight,
    padding: Spacing.md,
    fontSize: Typography.fontSize.base,
    color: Colors.text,
    marginBottom: Spacing.md,
  },
  pickBtn: {
    height: 46,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Colors.primary,
    borderStyle: 'dashed',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
    marginBottom: Spacing.md,
  },
  pickBtnText: { color: Colors.primary, fontWeight: Typography.fontWeight.semiBold },
  previewRow: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm, marginBottom: Spacing.md },
  previewWrap: { position: 'relative' },
  previewImg: { width: 64, height: 64, borderRadius: Radius.md },
  removeBadge: {
    position: 'absolute',
    top: -6,
    right: -6,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: '#B91C1C',
    justifyContent: 'center',
    alignItems: 'center',
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    padding: Spacing.md,
    borderRadius: Radius.md,
    backgroundColor: '#FEE2E2',
    marginTop: Spacing.sm,
  },
  errorText: { flex: 1, color: '#B91C1C', fontSize: Typography.fontSize.sm },
  footer: {
    paddingHorizontal: Spacing.xl,
    paddingVertical: Spacing.lg,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: Colors.borderLight,
    backgroundColor: Colors.background,
  },
  submitBtn: {
    height: 50,
    borderRadius: Radius.full,
    backgroundColor: '#B91C1C',
    justifyContent: 'center',
    alignItems: 'center',
  },
  btnDisabled: { opacity: 0.6 },
  submitBtnText: { color: Colors.textLight, fontWeight: Typography.fontWeight.semiBold, fontSize: Typography.fontSize.base },
});
