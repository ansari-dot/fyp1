import React, { useCallback, useEffect, useState } from 'react';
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
import { Colors } from '@/theme/colors';
import { Typography } from '@/theme/typography';
import { Radius } from '@/theme/radius';
import { Spacing } from '@/theme/spacing';
import { DISPUTE_STATUS_META } from '../constants/disputes.constants';
import { DisputesService } from '../services/disputes.service';
import { DisputeRecord, PickedEvidencePhoto } from '../types/disputes.types';

export const DisputeDetailScreen: React.FC = () => {
  const router = useRouter();
  const params = useLocalSearchParams<{ id?: string }>();
  const disputeId = params.id ? String(params.id) : '';

  const [dispute, setDispute] = useState<DisputeRecord | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [newPhotos, setNewPhotos] = useState<PickedEvidencePhoto[]>([]);
  const [caption, setCaption] = useState('');
  const [isUploading, setIsUploading] = useState(false);

  const loadDispute = useCallback(async () => {
    if (!disputeId) {
      setError('Invalid dispute identifier.');
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    setError(null);
    try {
      const data = await DisputesService.getDisputeById(disputeId);
      setDispute(data);
    } catch (err: any) {
      setError(err?.message || 'Unable to load dispute details.');
    } finally {
      setIsLoading(false);
    }
  }, [disputeId]);

  useEffect(() => {
    void loadDispute();
  }, [loadDispute]);

  const handleBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/disputes');
  };

  const pickEvidencePhotos = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('Permission Needed', 'Please allow photo library access to upload dispute evidence.');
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
      const name = asset.fileName || asset.uri.split('/').pop() || `evidence_${Date.now()}_${i}.jpg`;
      const type = asset.mimeType || (name.toLowerCase().endsWith('.png') ? 'image/png' : 'image/jpeg');
      return { uri: asset.uri, name, type };
    });

    setNewPhotos((prev) => [...prev, ...picked].slice(0, 5));
  };

  const handleUploadEvidence = async () => {
    if (!dispute || isUploading) return;
    if (newPhotos.length === 0) {
      Alert.alert('Select Photos', 'Please select at least 1 evidence photo before uploading.');
      return;
    }

    setIsUploading(true);
    try {
      const updated = await DisputesService.addEvidence(dispute.id, newPhotos, caption);
      setDispute(updated);
      setNewPhotos([]);
      setCaption('');
      Alert.alert('Evidence Uploaded', 'Your supporting evidence has been added to this dispute.');
    } catch (err: any) {
      Alert.alert('Upload Failed', err?.message || 'Unable to upload evidence.');
    } finally {
      setIsUploading(false);
    }
  };

  if (isLoading && !dispute) {
    return (
      <View style={styles.centerScreen}>
        <StatusBar style="dark" />
        <ActivityIndicator size="large" color={Colors.primary} />
      </View>
    );
  }

  if (!dispute) {
    return (
      <View style={styles.container}>
        <StatusBar style="dark" />
        <SafeAreaView edges={['top']} style={styles.safeArea}>
          <View style={styles.header}>
            <TouchableOpacity onPress={handleBack} style={styles.backBtn}>
              <Ionicons name="arrow-back" size={22} color={Colors.text} />
            </TouchableOpacity>
            <Text style={styles.headerTitle}>Dispute Details</Text>
            <View style={styles.placeholder} />
          </View>
          <View style={styles.errorWrap}>
            <Text style={styles.errorText}>{error || 'Dispute not found.'}</Text>
            <TouchableOpacity style={styles.retryBtn} onPress={() => void loadDispute()}>
              <Text style={styles.retryText}>Retry</Text>
            </TouchableOpacity>
          </View>
        </SafeAreaView>
      </View>
    );
  }

  const meta = DISPUTE_STATUS_META[dispute.status] || DISPUTE_STATUS_META.opened;

  return (
    <View style={styles.container}>
      <StatusBar style="dark" />
      <SafeAreaView edges={['top', 'bottom']} style={styles.safeArea}>
        <View style={styles.header}>
          <TouchableOpacity onPress={handleBack} style={styles.backBtn}>
            <Ionicons name="arrow-back" size={22} color={Colors.text} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Dispute #{dispute.id}</Text>
          <View style={styles.placeholder} />
        </View>

        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.flexOne}
        >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
          automaticallyAdjustKeyboardInsets
        >
          {/* Status Banner */}
          <View style={styles.card}>
            <View style={[styles.badge, { backgroundColor: meta.bg }]}>
              <Text style={[styles.badgeText, { color: meta.text }]}>{meta.label}</Text>
            </View>
            <Text style={styles.reasonTitle}>{dispute.reasonLabel}</Text>
            <Text style={styles.metaLine}>
              Swap #{dispute.swapRequestId} • Opened {dispute.createdAt}
            </Text>
            <Text style={styles.descText}>{dispute.description}</Text>

            {(dispute.senderItemTitle || dispute.receiverItemTitle) && (
              <View style={styles.itemsMetaBox}>
                <Text style={styles.itemsMetaLabel}>Swapped Garments</Text>
                <Text style={styles.itemsMetaValue}>
                  {dispute.senderItemTitle || 'Item A'} ↔ {dispute.receiverItemTitle || 'Item B'}
                </Text>
              </View>
            )}
          </View>

          {/* Participants */}
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Participants</Text>
            <View style={styles.partyRow}>
              <TouchableOpacity
                style={styles.partyBtn}
                onPress={() => router.push({ pathname: '/user-profile', params: { id: String(dispute.initiator.id) } })}
              >
                <Image source={dispute.initiator.avatar} style={styles.avatar} />
                <View style={styles.flexOne}>
                  <Text style={styles.partyRole}>Opened By</Text>
                  <Text style={styles.partyName}>{dispute.initiator.name}</Text>
                </View>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.partyBtn}
                onPress={() => router.push({ pathname: '/user-profile', params: { id: String(dispute.respondent.id) } })}
              >
                <Image source={dispute.respondent.avatar} style={styles.avatar} />
                <View style={styles.flexOne}>
                  <Text style={styles.partyRole}>Counterparty</Text>
                  <Text style={styles.partyName}>{dispute.respondent.name}</Text>
                </View>
              </TouchableOpacity>
            </View>
          </View>

          {/* Resolution Section (if finalized by Admin) */}
          {dispute.isResolved && (
            <View style={[styles.card, styles.resolutionCard]}>
              <Text style={styles.sectionTitle}>Tribunal Resolution</Text>
              <Text style={styles.resolutionMeta}>
                Decision: {dispute.statusLabel}
                {dispute.resolvedAt ? ` • ${dispute.resolvedAt}` : ''}
                {dispute.resolvedByName ? ` • By ${dispute.resolvedByName}` : ''}
              </Text>
              <Text style={styles.descText}>
                {dispute.resolutionNotes || 'Decision finalized by moderation team.'}
              </Text>
            </View>
          )}

          {/* Uploaded Evidences */}
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Evidence ({dispute.evidences.length})</Text>
            {dispute.evidences.length === 0 ? (
              <Text style={styles.emptyEvidence}>No evidence photos uploaded yet.</Text>
            ) : (
              <View style={styles.evidenceList}>
                {dispute.evidences.map((ev) => (
                  <View key={ev.id} style={styles.evidenceItem}>
                    <Image source={{ uri: ev.url }} style={styles.evidenceImg} resizeMode="cover" />
                    <View style={styles.flexOne}>
                      <Text style={styles.evidenceUploader}>
                        Uploaded by {ev.uploaderName} • {ev.createdAt}
                      </Text>
                      {ev.caption ? <Text style={styles.evidenceCaption}>{ev.caption}</Text> : null}
                    </View>
                  </View>
                ))}
              </View>
            )}
          </View>

          {/* Add Evidence (only while open/under review) */}
          {!dispute.isResolved && (
            <View style={styles.card}>
              <Text style={styles.sectionTitle}>Add Supporting Evidence</Text>
              <Text style={styles.helperText}>
                Attach up to 5 photos showing garment condition or shipping details. Status changes remain strictly moderated by ReWearX Admins.
              </Text>

              <TouchableOpacity style={styles.pickBtn} onPress={pickEvidencePhotos}>
                <Ionicons name="camera-outline" size={20} color={Colors.primary} />
                <Text style={styles.pickBtnText}>
                  Choose Photos ({newPhotos.length}/5)
                </Text>
              </TouchableOpacity>

              {newPhotos.length > 0 && (
                <View style={styles.previewRow}>
                  {newPhotos.map((p, idx) => (
                    <View key={`${p.uri}-${idx}`} style={styles.previewWrap}>
                      <Image source={{ uri: p.uri }} style={styles.previewImg} />
                      <TouchableOpacity
                        style={styles.removeBadge}
                        onPress={() => setNewPhotos((prev) => prev.filter((_, i) => i !== idx))}
                      >
                        <Ionicons name="close" size={12} color="#FFF" />
                      </TouchableOpacity>
                    </View>
                  ))}
                </View>
              )}

              <TextInput
                style={styles.captionInput}
                placeholder="Optional caption for these photos..."
                placeholderTextColor={Colors.textMuted}
                value={caption}
                onChangeText={setCaption}
                maxLength={250}
              />

              <TouchableOpacity
                style={[styles.submitBtn, (isUploading || newPhotos.length === 0) && styles.btnDisabled]}
                onPress={handleUploadEvidence}
                disabled={isUploading || newPhotos.length === 0}
              >
                {isUploading ? (
                  <ActivityIndicator size="small" color={Colors.textLight} />
                ) : (
                  <Text style={styles.submitBtnText}>Upload Evidence</Text>
                )}
              </TouchableOpacity>
            </View>
          )}
        </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  safeArea: { flex: 1 },
  flexOne: { flex: 1 },
  centerScreen: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: Colors.background },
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
  scrollContent: { padding: Spacing.xl, gap: Spacing.md },
  card: {
    backgroundColor: Colors.card,
    borderRadius: Radius.xl,
    padding: Spacing.lg,
    borderWidth: 1,
    borderColor: Colors.borderLight,
  },
  resolutionCard: {
    borderColor: Colors.primary,
    backgroundColor: '#F3F7F4',
  },
  badge: { alignSelf: 'flex-start', paddingHorizontal: Spacing.md, paddingVertical: 4, borderRadius: Radius.full, marginBottom: Spacing.sm },
  badgeText: { fontSize: Typography.fontSize.xs, fontWeight: Typography.fontWeight.bold },
  reasonTitle: { fontFamily: Typography.fontFamily.brand, fontSize: Typography.fontSize.xl, fontWeight: Typography.fontWeight.bold, color: Colors.text },
  metaLine: { fontSize: Typography.fontSize.xs, color: Colors.textMuted, marginTop: 4, marginBottom: Spacing.md },
  descText: { fontSize: Typography.fontSize.base, color: Colors.text, lineHeight: 22 },
  itemsMetaBox: { marginTop: Spacing.md, paddingTop: Spacing.md, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: Colors.borderLight },
  itemsMetaLabel: { fontSize: Typography.fontSize.xs, color: Colors.textMuted },
  itemsMetaValue: { fontSize: Typography.fontSize.sm, fontWeight: Typography.fontWeight.semiBold, color: Colors.text, marginTop: 2 },
  sectionTitle: { fontSize: Typography.fontSize.base, fontWeight: Typography.fontWeight.bold, color: Colors.text, marginBottom: Spacing.md },
  partyRow: { flexDirection: 'row', gap: Spacing.md },
  partyBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, padding: Spacing.sm, borderRadius: Radius.lg, backgroundColor: Colors.background },
  avatar: { width: 36, height: 36, borderRadius: 18, backgroundColor: '#EAE6DE' },
  partyRole: { fontSize: 11, color: Colors.textMuted },
  partyName: { fontSize: Typography.fontSize.sm, fontWeight: Typography.fontWeight.semiBold, color: Colors.text },
  resolutionMeta: { fontSize: Typography.fontSize.xs, color: Colors.primary, fontWeight: Typography.fontWeight.semiBold, marginBottom: Spacing.sm },
  emptyEvidence: { fontSize: Typography.fontSize.sm, color: Colors.textMuted },
  evidenceList: { gap: Spacing.md },
  evidenceItem: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
  evidenceImg: { width: 64, height: 64, borderRadius: Radius.md, backgroundColor: '#EAE6DE' },
  evidenceUploader: { fontSize: Typography.fontSize.xs, color: Colors.textSecondary, fontWeight: Typography.fontWeight.medium },
  evidenceCaption: { fontSize: Typography.fontSize.sm, color: Colors.text, marginTop: 2 },
  helperText: { fontSize: Typography.fontSize.xs, color: Colors.textSecondary, marginBottom: Spacing.md, lineHeight: 18 },
  pickBtn: {
    height: 44,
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
  pickBtnText: { color: Colors.primary, fontWeight: Typography.fontWeight.semiBold, fontSize: Typography.fontSize.sm },
  previewRow: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm, marginBottom: Spacing.md },
  previewWrap: { position: 'relative' },
  previewImg: { width: 62, height: 62, borderRadius: Radius.md },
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
  captionInput: {
    height: 44,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Colors.borderLight,
    backgroundColor: Colors.background,
    paddingHorizontal: Spacing.md,
    color: Colors.text,
    marginBottom: Spacing.md,
  },
  submitBtn: {
    height: 48,
    borderRadius: Radius.full,
    backgroundColor: Colors.primary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  btnDisabled: { opacity: 0.55 },
  submitBtnText: { color: Colors.textLight, fontWeight: Typography.fontWeight.semiBold },
  errorWrap: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: Spacing.xl, gap: Spacing.md },
  errorText: { color: '#B91C1C', textAlign: 'center' },
  retryBtn: { paddingHorizontal: Spacing.xl, paddingVertical: Spacing.md, borderRadius: Radius.full, backgroundColor: Colors.primary },
  retryText: { color: Colors.textLight, fontWeight: Typography.fontWeight.semiBold },
});
