import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  RefreshControl,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { ExpandableText } from '@/components/ExpandableText';
import { Colors } from '@/theme/colors';
import { Typography } from '@/theme/typography';
import { Radius } from '@/theme/radius';
import { Spacing } from '@/theme/spacing';
import { DISPUTE_STATUS_META } from '../constants/disputes.constants';
import { DisputesService } from '../services/disputes.service';
import { DisputeRecord } from '../types/disputes.types';

export const DisputesHistoryScreen: React.FC = () => {
  const router = useRouter();
  const [disputes, setDisputes] = useState<DisputeRecord[]>([]);
  const [filter, setFilter] = useState<'all' | 'active' | 'resolved'>('all');
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadDisputes = useCallback(async (refresh = false) => {
    if (refresh) setIsRefreshing(true);
    else setIsLoading(true);
    setError(null);
    try {
      const list = await DisputesService.listMyDisputes();
      setDisputes(list);
    } catch (err: any) {
      setError(err?.message || 'Unable to load disputes.');
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadDisputes();
  }, [loadDisputes]);

  const filtered = useMemo(() => {
    if (filter === 'active') return disputes.filter((d) => !d.isResolved);
    if (filter === 'resolved') return disputes.filter((d) => d.isResolved);
    return disputes;
  }, [disputes, filter]);

  const handleBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/my-swaps');
  };

  const renderCard = ({ item }: { item: DisputeRecord }) => {
    const meta = DISPUTE_STATUS_META[item.status] || DISPUTE_STATUS_META.opened;
    return (
      <TouchableOpacity
        style={styles.card}
        onPress={() => router.push({ pathname: '/dispute-detail', params: { id: item.id } })}
        activeOpacity={0.85}
      >
        <View style={styles.cardTopRow}>
          <Text style={styles.disputeNum}>Dispute #{item.id} • Swap #{item.swapRequestId}</Text>
          <View style={[styles.badge, { backgroundColor: meta.bg }]}>
            <Text style={[styles.badgeText, { color: meta.text }]}>{meta.label}</Text>
          </View>
        </View>

        <Text style={styles.reasonTitle}>{item.reasonLabel}</Text>
        <ExpandableText
          text={item.description}
          previewLines={3}
          collapseThresholdChars={120}
          style={styles.description}
        />

        <View style={styles.cardFooter}>
          <Text style={styles.partiesText} numberOfLines={1}>
            {item.initiator.name} vs {item.respondent.name}
          </Text>
          <Text style={styles.dateText}>{item.createdAt}</Text>
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <View style={styles.container}>
      <StatusBar style="dark" />
      <SafeAreaView edges={['top']} style={styles.safeArea}>
        <View style={styles.header}>
          <TouchableOpacity onPress={handleBack} style={styles.backBtn}>
            <Ionicons name="arrow-back" size={22} color={Colors.text} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Dispute Center</Text>
          <View style={styles.placeholder} />
        </View>

        {/* Filter Chips */}
        <View style={styles.filterRow}>
          {(['all', 'active', 'resolved'] as const).map((key) => {
            const active = filter === key;
            const label = key === 'all' ? 'All' : key === 'active' ? 'Open & Review' : 'Resolved';
            return (
              <TouchableOpacity
                key={key}
                style={[styles.filterChip, active && styles.filterChipActive]}
                onPress={() => setFilter(key)}
              >
                <Text style={[styles.filterText, active && styles.filterTextActive]}>{label}</Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {error && (
          <TouchableOpacity style={styles.errorBanner} onPress={() => void loadDisputes(true)}>
            <Text style={styles.errorText}>{error} Tap to retry.</Text>
          </TouchableOpacity>
        )}

        {isLoading && disputes.length === 0 ? (
          <View style={styles.centerBox}>
            <ActivityIndicator size="large" color={Colors.primary} />
          </View>
        ) : (
          <FlatList
            data={filtered}
            keyExtractor={(item) => item.id}
            renderItem={renderCard}
            contentContainerStyle={styles.listContent}
            refreshControl={
              <RefreshControl
                refreshing={isRefreshing}
                onRefresh={() => void loadDisputes(true)}
                tintColor={Colors.primary}
              />
            }
            ListEmptyComponent={
              <View style={styles.emptyBox}>
                <Ionicons name="shield-checkmark-outline" size={44} color={Colors.textMuted} />
                <Text style={styles.emptyTitle}>No Disputes Found</Text>
                <Text style={styles.emptySubtitle}>
                  Need to report an issue on an accepted or completed swap? Open a dispute directly from your Swap history.
                </Text>
                <TouchableOpacity
                  style={styles.swapsBtn}
                  onPress={() => router.push('/my-swaps')}
                >
                  <Text style={styles.swapsBtnText}>Go to My Swaps</Text>
                </TouchableOpacity>
              </View>
            }
          />
        )}
      </SafeAreaView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  safeArea: { flex: 1 },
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
  filterRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.xl,
    paddingVertical: Spacing.md,
  },
  filterChip: {
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm,
    borderRadius: Radius.full,
    backgroundColor: Colors.card,
    borderWidth: 1,
    borderColor: Colors.borderLight,
  },
  filterChipActive: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  filterText: { fontSize: Typography.fontSize.sm, color: Colors.textSecondary },
  filterTextActive: { color: Colors.textLight, fontWeight: Typography.fontWeight.semiBold },
  errorBanner: {
    marginHorizontal: Spacing.xl,
    marginBottom: Spacing.sm,
    padding: Spacing.md,
    borderRadius: Radius.md,
    backgroundColor: '#FEE2E2',
  },
  errorText: { color: '#B91C1C', fontSize: Typography.fontSize.sm, textAlign: 'center' },
  centerBox: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  listContent: { paddingBottom: Spacing.xxxl, paddingHorizontal: Spacing.xl },
  card: {
    backgroundColor: Colors.card,
    borderRadius: Radius.xl,
    padding: Spacing.lg,
    marginBottom: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.borderLight,
  },
  cardTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: Spacing.sm,
    gap: Spacing.sm,
  },
  disputeNum: { fontSize: Typography.fontSize.xs, color: Colors.textMuted, fontWeight: Typography.fontWeight.medium },
  badge: { paddingHorizontal: Spacing.sm, paddingVertical: 4, borderRadius: Radius.full },
  badgeText: { fontSize: 11, fontWeight: Typography.fontWeight.bold },
  reasonTitle: {
    fontSize: Typography.fontSize.base,
    fontWeight: Typography.fontWeight.bold,
    color: Colors.text,
    marginBottom: 4,
  },
  description: { fontSize: Typography.fontSize.sm, color: Colors.textSecondary, lineHeight: 19 },
  cardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: Spacing.md,
    paddingTop: Spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: Colors.borderLight,
  },
  partiesText: { fontSize: Typography.fontSize.xs, color: Colors.text, flex: 1, marginRight: Spacing.sm },
  dateText: { fontSize: Typography.fontSize.xs, color: Colors.textMuted },
  emptyBox: { alignItems: 'center', paddingTop: 60, paddingHorizontal: Spacing.lg, gap: Spacing.md },
  emptyTitle: {
    fontFamily: Typography.fontFamily.brand,
    fontSize: Typography.fontSize.xl,
    fontWeight: Typography.fontWeight.bold,
    color: Colors.text,
  },
  emptySubtitle: { fontSize: Typography.fontSize.sm, color: Colors.textSecondary, textAlign: 'center', lineHeight: 20 },
  swapsBtn: {
    marginTop: Spacing.sm,
    paddingHorizontal: Spacing.xl,
    paddingVertical: Spacing.md,
    borderRadius: Radius.full,
    backgroundColor: Colors.primary,
  },
  swapsBtnText: { color: Colors.textLight, fontWeight: Typography.fontWeight.semiBold },
});
