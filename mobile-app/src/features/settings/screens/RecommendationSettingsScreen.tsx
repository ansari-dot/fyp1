import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { apiClient } from '@/services/api/apiClient';
import { useAuthStore } from '@/features/auth/store/auth.store';
import { AuthUserPreferences } from '@/features/auth/types/auth.types';
import {
  CONDITION_OPTIONS,
  GENDER_OPTIONS,
  ONBOARDING_COLORS,
  ONBOARDING_SIZES,
  ONBOARDING_STYLES,
} from '@/features/onboarding/constants/onboarding.constants';
import { OnboardingService } from '@/features/onboarding/services/onboarding.service';
import {
  OnboardingCategory,
  PreferredCondition,
  PreferredGender,
} from '@/features/onboarding/types/onboarding.types';
import { SettingsHeader } from '../components/SettingsHeader';
import { Colors } from '@/theme/colors';
import { Radius } from '@/theme/radius';
import { Spacing } from '@/theme/spacing';
import { Typography } from '@/theme/typography';

export const RecommendationSettingsScreen: React.FC = () => {
  const router = useRouter();
  const authUser = useAuthStore((s) => s.user);
  const setUser = useAuthStore((s) => s.setUser);

  const [categories, setCategories] = useState<OnboardingCategory[]>([]);
  const [selectedCategories, setSelectedCategories] = useState<number[]>(() =>
    Array.isArray(authUser?.preferences?.preferredCategories)
      ? authUser!.preferences!.preferredCategories!
          .map((v) => Number(v))
          .filter((n) => Number.isInteger(n) && n > 0)
      : []
  );
  const [selectedStyles, setSelectedStyles] = useState<string[]>(
    () => authUser?.preferences?.preferredStyles || []
  );
  const [selectedSizes, setSelectedSizes] = useState<string[]>(
    () => authUser?.preferences?.preferredSizes || []
  );
  const [selectedColors, setSelectedColors] = useState<string[]>(
    () => authUser?.preferences?.preferredColors || []
  );
  const [preferredGender, setPreferredGender] = useState<PreferredGender>(
    () => authUser?.preferences?.preferredGender || 'any'
  );
  const [preferredCondition, setPreferredCondition] = useState<PreferredCondition>(
    () => authUser?.preferences?.preferredCondition || 'any'
  );

  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.all([
      OnboardingService.getCategories().catch(() => []),
      apiClient.get<AuthUserPreferences>('/users/me/preferences').catch(() => null),
    ]).then(([cats, prefs]) => {
      if (!active) return;
      setCategories(cats);
      if (prefs) {
        if (Array.isArray(prefs.preferredCategories)) {
          setSelectedCategories(
            prefs.preferredCategories
              .map((v) => Number(v))
              .filter((n) => Number.isInteger(n) && n > 0)
          );
        }
        if (Array.isArray(prefs.preferredStyles)) setSelectedStyles(prefs.preferredStyles);
        if (Array.isArray(prefs.preferredSizes)) setSelectedSizes(prefs.preferredSizes);
        if (Array.isArray(prefs.preferredColors)) setSelectedColors(prefs.preferredColors);
        if (prefs.preferredGender) setPreferredGender(prefs.preferredGender);
        if (prefs.preferredCondition) setPreferredCondition(prefs.preferredCondition);
      }
      setIsLoading(false);
    });
    return () => {
      active = false;
    };
  }, []);

  const toggleItem = <T,>(
    list: T[],
    setList: React.Dispatch<React.SetStateAction<T[]>>,
    item: T
  ) => {
    setList(list.includes(item) ? list.filter((x) => x !== item) : [...list, item]);
  };

  const handleClearAll = () => {
    setSelectedCategories([]);
    setSelectedStyles([]);
    setSelectedSizes([]);
    setSelectedColors([]);
    setPreferredGender('any');
    setPreferredCondition('any');
  };

  const handleSave = async () => {
    if (isSaving) return;
    setIsSaving(true);
    try {
      const updatedPrefs = await apiClient.put<AuthUserPreferences>('/users/me/preferences', {
        preferredCategories: selectedCategories,
        preferredStyles: selectedStyles,
        preferredSizes: selectedSizes,
        preferredColors: selectedColors,
        preferredGender,
        preferredCondition,
      });

      if (authUser) {
        setUser({
          ...authUser,
          preferences: {
            ...authUser.preferences,
            ...(updatedPrefs || {}),
            preferredCategories: selectedCategories,
            preferredStyles: selectedStyles,
            preferredSizes: selectedSizes,
            preferredColors: selectedColors,
            preferredGender,
            preferredCondition,
          },
        });
      }

      Alert.alert(
        'Preferences Saved',
        'Your Recommended feed will now show items matching your selected interests.',
        [
          {
            text: 'Done',
            onPress: () => (router.canGoBack() ? router.back() : router.replace('/settings')),
          },
        ]
      );
    } catch (err: any) {
      Alert.alert('Save Failed', err?.message || 'Unable to save recommendation preferences.');
    } finally {
      setIsSaving(false);
    }
  };

  const totalSelected =
    selectedCategories.length +
    selectedStyles.length +
    selectedSizes.length +
    selectedColors.length +
    (preferredGender !== 'any' ? 1 : 0) +
    (preferredCondition !== 'any' ? 1 : 0);

  return (
    <View style={styles.container}>
      <StatusBar style="dark" />
      <SafeAreaView edges={['top']} style={styles.safeArea}>
        <SettingsHeader
          title="Recommendation Preferences"
          onBack={() => (router.canGoBack() ? router.back() : router.replace('/settings'))}
        />

        {isLoading ? (
          <View style={styles.loaderWrap}>
            <ActivityIndicator size="large" color={Colors.primary} />
          </View>
        ) : (
          <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
            {/* Summary Banner */}
            <View style={styles.summaryBanner}>
              <View style={styles.summaryIconWrap}>
                <Ionicons name="sparkles" size={20} color={Colors.primary} />
              </View>
              <View style={styles.summaryTextCol}>
                <Text style={styles.summaryTitle}>
                  {totalSelected > 0
                    ? `${totalSelected} active interest filter${totalSelected === 1 ? '' : 's'}`
                    : 'All items shown'}
                </Text>
                <Text style={styles.summarySubtitle}>
                  Your "Recommended for you" section strictly matches what you pick here.
                </Text>
              </View>
              {totalSelected > 0 && (
                <TouchableOpacity onPress={handleClearAll} style={styles.clearBtn}>
                  <Text style={styles.clearBtnText}>Clear</Text>
                </TouchableOpacity>
              )}
            </View>

            {/* Categories */}
            <View style={styles.card}>
              <View style={styles.cardHeader}>
                <View style={styles.cardTitleGroup}>
                  <View style={styles.smallIconBadge}>
                    <Ionicons name="grid-outline" size={15} color={Colors.primary} />
                  </View>
                  <Text style={styles.cardTitle}>Categories & Interests</Text>
                </View>
                <Text style={styles.countBadge}>{selectedCategories.length} selected</Text>
              </View>
              <View style={styles.chipRow}>
                {categories.map((cat) => {
                  const active = selectedCategories.includes(cat.id);
                  return (
                    <TouchableOpacity
                      key={cat.id}
                      style={[styles.chip, active && styles.chipActive]}
                      onPress={() => toggleItem(selectedCategories, setSelectedCategories, cat.id)}
                      activeOpacity={0.75}
                    >
                      {active && <Ionicons name="checkmark" size={13} color={Colors.textLight} />}
                      <Text style={[styles.chipText, active && styles.chipTextActive]}>
                        {cat.name}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>

            {/* Styles */}
            <View style={styles.card}>
              <View style={styles.cardHeader}>
                <View style={styles.cardTitleGroup}>
                  <View style={[styles.smallIconBadge, { backgroundColor: Colors.accentLight }]}>
                    <Ionicons name="color-palette-outline" size={15} color={Colors.accent} />
                  </View>
                  <Text style={styles.cardTitle}>Wardrobe Vibe</Text>
                </View>
                <Text style={styles.countBadge}>{selectedStyles.length} selected</Text>
              </View>
              <View style={styles.chipRow}>
                {ONBOARDING_STYLES.map((styleName) => {
                  const active = selectedStyles.includes(styleName);
                  return (
                    <TouchableOpacity
                      key={styleName}
                      style={[styles.chip, active && styles.chipActive]}
                      onPress={() => toggleItem(selectedStyles, setSelectedStyles, styleName)}
                      activeOpacity={0.75}
                    >
                      {active && <Ionicons name="checkmark" size={13} color={Colors.textLight} />}
                      <Text style={[styles.chipText, active && styles.chipTextActive]}>
                        {styleName}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>

            {/* Fit & Condition */}
            <View style={styles.card}>
              <View style={styles.cardHeader}>
                <View style={styles.cardTitleGroup}>
                  <View style={styles.smallIconBadge}>
                    <Ionicons name="shirt-outline" size={15} color={Colors.primary} />
                  </View>
                  <Text style={styles.cardTitle}>Preferred Fit & Condition</Text>
                </View>
              </View>
              <Text style={styles.subLabel}>Fit</Text>
              <View style={[styles.chipRow, { marginBottom: Spacing.md }]}>
                {GENDER_OPTIONS.map((opt) => {
                  const active = preferredGender === opt.value;
                  return (
                    <TouchableOpacity
                      key={opt.value}
                      style={[styles.chip, active && styles.chipActive]}
                      onPress={() => setPreferredGender(opt.value)}
                      activeOpacity={0.75}
                    >
                      <Text style={[styles.chipText, active && styles.chipTextActive]}>
                        {opt.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <Text style={styles.subLabel}>Minimum Condition</Text>
              <View style={styles.chipRow}>
                {CONDITION_OPTIONS.map((opt) => {
                  const active = preferredCondition === opt.value;
                  return (
                    <TouchableOpacity
                      key={opt.value}
                      style={[styles.chip, active && styles.chipActive]}
                      onPress={() => setPreferredCondition(opt.value)}
                      activeOpacity={0.75}
                    >
                      <Text style={[styles.chipText, active && styles.chipTextActive]}>
                        {opt.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>

            {/* Sizes & Colors */}
            <View style={styles.card}>
              <View style={styles.cardHeader}>
                <View style={styles.cardTitleGroup}>
                  <View style={[styles.smallIconBadge, { backgroundColor: Colors.accentLight }]}>
                    <Ionicons name="resize-outline" size={15} color={Colors.accent} />
                  </View>
                  <Text style={styles.cardTitle}>Sizes & Colors</Text>
                </View>
              </View>
              <Text style={styles.subLabel}>Sizes</Text>
              <View style={[styles.chipRow, { marginBottom: Spacing.md }]}>
                {ONBOARDING_SIZES.map((sz) => {
                  const active = selectedSizes.includes(sz);
                  return (
                    <TouchableOpacity
                      key={sz}
                      style={[styles.chip, active && styles.chipActive]}
                      onPress={() => toggleItem(selectedSizes, setSelectedSizes, sz)}
                      activeOpacity={0.75}
                    >
                      <Text style={[styles.chipText, active && styles.chipTextActive]}>{sz}</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <Text style={styles.subLabel}>Favorite Colors</Text>
              <View style={styles.chipRow}>
                {ONBOARDING_COLORS.map((col) => {
                  const active = selectedColors.includes(col);
                  return (
                    <TouchableOpacity
                      key={col}
                      style={[styles.chip, active && styles.chipActive]}
                      onPress={() => toggleItem(selectedColors, setSelectedColors, col)}
                      activeOpacity={0.75}
                    >
                      <Text style={[styles.chipText, active && styles.chipTextActive]}>{col}</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>

            <TouchableOpacity
              style={styles.saveBtn}
              onPress={() => void handleSave()}
              disabled={isSaving}
              activeOpacity={0.85}
            >
              {isSaving ? (
                <ActivityIndicator size="small" color={Colors.textLight} />
              ) : (
                <>
                  <Ionicons name="checkmark-circle-outline" size={18} color={Colors.textLight} />
                  <Text style={styles.saveBtnText}>Save Preferences</Text>
                </>
              )}
            </TouchableOpacity>
          </ScrollView>
        )}
      </SafeAreaView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  safeArea: { flex: 1 },
  loaderWrap: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  content: { padding: Spacing.xl, gap: Spacing.md, paddingBottom: 110 },
  summaryBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    backgroundColor: Colors.primaryLight,
    borderRadius: Radius.xl,
    padding: Spacing.lg,
  },
  summaryIconWrap: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: Colors.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  summaryTextCol: { flex: 1 },
  summaryTitle: {
    fontFamily: Typography.fontFamily.brand,
    fontSize: Typography.fontSize.base,
    fontWeight: Typography.fontWeight.bold,
    color: Colors.primaryDark,
  },
  summarySubtitle: {
    fontSize: Typography.fontSize.xs,
    color: Colors.textSecondary,
    marginTop: 2,
    lineHeight: 16,
  },
  clearBtn: {
    paddingHorizontal: Spacing.md,
    paddingVertical: 6,
    borderRadius: Radius.full,
    backgroundColor: Colors.card,
  },
  clearBtnText: {
    fontSize: Typography.fontSize.xs,
    fontWeight: Typography.fontWeight.semiBold,
    color: Colors.primary,
  },
  card: {
    backgroundColor: Colors.card,
    borderRadius: Radius.xl,
    padding: Spacing.lg,
    borderWidth: 1,
    borderColor: Colors.borderLight,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.03,
    shadowRadius: 6,
    elevation: 1,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.md,
  },
  cardTitleGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  smallIconBadge: {
    width: 28,
    height: 28,
    borderRadius: 9,
    backgroundColor: Colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardTitle: {
    fontFamily: Typography.fontFamily.brand,
    fontSize: Typography.fontSize.base,
    fontWeight: Typography.fontWeight.bold,
    color: Colors.text,
  },
  countBadge: {
    fontSize: Typography.fontSize.xs,
    fontWeight: Typography.fontWeight.semiBold,
    color: Colors.primary,
  },
  subLabel: {
    fontSize: Typography.fontSize.xs,
    fontWeight: Typography.fontWeight.bold,
    color: Colors.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    marginBottom: Spacing.sm,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderRadius: Radius.full,
    backgroundColor: Colors.cardSubtle,
    borderWidth: 1,
    borderColor: Colors.borderLight,
  },
  chipActive: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  chipText: {
    fontSize: Typography.fontSize.xs + 1,
    fontWeight: Typography.fontWeight.medium,
    color: Colors.text,
  },
  chipTextActive: {
    color: Colors.textLight,
    fontWeight: Typography.fontWeight.semiBold,
  },
  saveBtn: {
    marginTop: Spacing.sm,
    flexDirection: 'row',
    gap: Spacing.sm,
    backgroundColor: Colors.primary,
    paddingVertical: Spacing.md + 3,
    borderRadius: Radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: Colors.primaryDark,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 3,
  },
  saveBtnText: {
    color: Colors.textLight,
    fontSize: Typography.fontSize.base,
    fontWeight: Typography.fontWeight.bold,
  },
});
