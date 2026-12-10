import React from 'react';
import {
  ActivityIndicator,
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
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '@/theme/colors';
import { Typography } from '@/theme/typography';
import { Radius } from '@/theme/radius';
import { Spacing } from '@/theme/spacing';
import {
  CONDITION_OPTIONS,
  GENDER_OPTIONS,
  ONBOARDING_COLORS,
  ONBOARDING_SIZES,
  ONBOARDING_STYLES,
  RADIUS_OPTIONS,
} from '../constants/onboarding.constants';
import { useOnboarding } from '../hooks/useOnboarding';

export const OnboardingScreen: React.FC = () => {
  const {
    step,
    totalSteps,
    form,
    setForm,
    categories,
    isLoadingCategories,
    categoriesError,
    reloadCategories,
    isLocating,
    isSubmitting,
    stepError,
    toggleStyle,
    toggleCategory,
    toggleSize,
    toggleColor,
    detectCurrentLocation,
    handleBack,
    handleNext,
    handleSubmit,
  } = useOnboarding();

  const progressPct = `${Math.round((step / totalSteps) * 100)}%` as `${number}%`;

  return (
    <View style={styles.container}>
      <StatusBar style="dark" />
      <SafeAreaView edges={['top', 'bottom']} style={styles.safeArea}>
        {/* Top Progress Header */}
        <View style={styles.header}>
          <View style={styles.headerTopRow}>
            {step > 1 ? (
              <TouchableOpacity
                onPress={handleBack}
                style={styles.backBtn}
                disabled={isSubmitting}
                accessibilityRole="button"
                accessibilityLabel="Previous onboarding step"
              >
                <Ionicons name="arrow-back" size={22} color={Colors.text} />
              </TouchableOpacity>
            ) : (
              <View style={styles.backPlaceholder} />
            )}
            <Text style={styles.stepIndicator}>
              Step {step} of {totalSteps}
            </Text>
            <View style={styles.backPlaceholder} />
          </View>

          <View style={styles.progressTrack}>
            <View style={[styles.progressFill, { width: progressPct }]} />
          </View>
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
            {step === 1 && (
              <View>
                <Text style={styles.title}>What is your wardrobe vibe?</Text>
                <Text style={styles.subtitle}>
                  Pick your favorite fashion aesthetics to personalize your ReWearX swap feed.
                </Text>

                <View style={styles.chipGrid}>
                  {ONBOARDING_STYLES.map((styleName) => {
                    const selected = form.preferredStyles.includes(styleName);
                    return (
                      <TouchableOpacity
                        key={styleName}
                        style={[styles.chip, selected && styles.chipSelected]}
                        onPress={() => toggleStyle(styleName)}
                        activeOpacity={0.8}
                      >
                        <Text style={[styles.chipText, selected && styles.chipTextSelected]}>
                          {styleName}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>
            )}

            {step === 2 && (
              <View>
                <Text style={styles.title}>Favorite Categories</Text>
                <Text style={styles.subtitle}>
                  Choose the garment types you want to discover and trade most.
                </Text>

                {isLoadingCategories ? (
                  <View style={styles.centerBox}>
                    <ActivityIndicator size="large" color={Colors.primary} />
                  </View>
                ) : categoriesError ? (
                  <View style={styles.errorCard}>
                    <Text style={styles.errorCardText}>{categoriesError}</Text>
                    <TouchableOpacity style={styles.retryBtn} onPress={reloadCategories}>
                      <Text style={styles.retryBtnText}>Retry Categories</Text>
                    </TouchableOpacity>
                  </View>
                ) : (
                  <View style={styles.chipGrid}>
                    {categories.map((cat) => {
                      const selected = form.preferredCategories.includes(cat.id);
                      return (
                        <TouchableOpacity
                          key={cat.id}
                          style={[styles.chip, selected && styles.chipSelected]}
                          onPress={() => toggleCategory(cat.id)}
                          activeOpacity={0.8}
                        >
                          <Text style={[styles.chipText, selected && styles.chipTextSelected]}>
                            {cat.name}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                )}
              </View>
            )}

            {step === 3 && (
              <View>
                <Text style={styles.title}>Sizes & Quality</Text>
                <Text style={styles.subtitle}>
                  Tell us your preferred sizes, condition, and optional colors.
                </Text>

                <Text style={styles.sectionLabel}>Preferred Sizes</Text>
                <View style={styles.chipGrid}>
                  {ONBOARDING_SIZES.map((sz) => {
                    const selected = form.preferredSizes.includes(sz);
                    return (
                      <TouchableOpacity
                        key={sz}
                        style={[styles.chip, selected && styles.chipSelected]}
                        onPress={() => toggleSize(sz)}
                        activeOpacity={0.8}
                      >
                        <Text style={[styles.chipText, selected && styles.chipTextSelected]}>
                          {sz}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                <Text style={styles.sectionLabel}>Minimum Condition</Text>
                <View style={styles.chipGrid}>
                  {CONDITION_OPTIONS.map((opt) => {
                    const selected = form.preferredCondition === opt.value;
                    return (
                      <TouchableOpacity
                        key={opt.value}
                        style={[styles.chip, selected && styles.chipSelected]}
                        onPress={() => setForm((p) => ({ ...p, preferredCondition: opt.value }))}
                        activeOpacity={0.8}
                      >
                        <Text style={[styles.chipText, selected && styles.chipTextSelected]}>
                          {opt.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                <Text style={styles.sectionLabel}>Favorite Colors (Optional)</Text>
                <View style={styles.chipGrid}>
                  {ONBOARDING_COLORS.map((col) => {
                    const selected = form.preferredColors.includes(col);
                    return (
                      <TouchableOpacity
                        key={col}
                        style={[styles.chip, selected && styles.chipSelected]}
                        onPress={() => toggleColor(col)}
                        activeOpacity={0.8}
                      >
                        <Text style={[styles.chipText, selected && styles.chipTextSelected]}>
                          {col}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>
            )}

            {step === 4 && (
              <View>
                <Text style={styles.title}>Fit & Nearby Swaps</Text>
                <Text style={styles.subtitle}>
                  Set your fit preference and neighborhood radius for convenient local exchanges.
                </Text>

                <Text style={styles.sectionLabel}>Preferred Fit / Department</Text>
                <View style={styles.chipGrid}>
                  {GENDER_OPTIONS.map((opt) => {
                    const selected = form.preferredGender === opt.value;
                    return (
                      <TouchableOpacity
                        key={opt.value}
                        style={[styles.chip, selected && styles.chipSelected]}
                        onPress={() => setForm((p) => ({ ...p, preferredGender: opt.value }))}
                        activeOpacity={0.8}
                      >
                        <Text style={[styles.chipText, selected && styles.chipTextSelected]}>
                          {opt.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                <Text style={styles.sectionLabel}>Neighborhood / City</Text>
                <View style={styles.locationRow}>
                  <TextInput
                    style={styles.locationInput}
                    placeholder="e.g. F-7, Islamabad"
                    placeholderTextColor={Colors.textMuted}
                    value={form.location}
                    onChangeText={(location) => setForm((p) => ({ ...p, location }))}
                    maxLength={140}
                  />
                  <TouchableOpacity
                    style={styles.gpsBtn}
                    onPress={detectCurrentLocation}
                    disabled={isLocating}
                  >
                    {isLocating ? (
                      <ActivityIndicator size="small" color={Colors.textLight} />
                    ) : (
                      <Ionicons name="locate" size={18} color={Colors.textLight} />
                    )}
                    <Text style={styles.gpsBtnText}>{isLocating ? 'Locating' : 'Use GPS'}</Text>
                  </TouchableOpacity>
                </View>

                <Text style={styles.sectionLabel}>Discovery Radius: {form.preferredRadiusKm} km</Text>
                <View style={styles.chipGrid}>
                  {RADIUS_OPTIONS.map((km) => {
                    const selected = form.preferredRadiusKm === km;
                    return (
                      <TouchableOpacity
                        key={km}
                        style={[styles.chip, selected && styles.chipSelected]}
                        onPress={() => setForm((p) => ({ ...p, preferredRadiusKm: km }))}
                        activeOpacity={0.8}
                      >
                        <Text style={[styles.chipText, selected && styles.chipTextSelected]}>
                          {km} km
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>
            )}

            {stepError && (
              <View style={styles.validationBanner}>
                <Ionicons name="alert-circle" size={18} color="#B91C1C" />
                <Text style={styles.validationText}>{stepError}</Text>
              </View>
            )}
          </ScrollView>

          {/* Bottom CTA */}
          <View style={styles.footer}>
            {step < totalSteps ? (
              <TouchableOpacity
                style={styles.primaryBtn}
                onPress={handleNext}
                activeOpacity={0.85}
              >
                <Text style={styles.primaryBtnText}>Continue</Text>
                <Ionicons name="arrow-forward" size={18} color={Colors.textLight} />
              </TouchableOpacity>
            ) : (
              <TouchableOpacity
                style={[styles.primaryBtn, isSubmitting && styles.btnDisabled]}
                onPress={handleSubmit}
                disabled={isSubmitting}
                activeOpacity={0.85}
              >
                {isSubmitting ? (
                  <ActivityIndicator size="small" color={Colors.textLight} />
                ) : (
                  <Text style={styles.primaryBtnText}>Start Swapping</Text>
                )}
              </TouchableOpacity>
            )}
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
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.sm,
    paddingBottom: Spacing.md,
  },
  headerTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: Spacing.md,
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
  backPlaceholder: { width: 36, height: 36 },
  stepIndicator: {
    fontFamily: Typography.fontFamily.sans,
    fontSize: Typography.fontSize.sm,
    fontWeight: Typography.fontWeight.semiBold,
    color: Colors.textSecondary,
  },
  progressTrack: {
    height: 6,
    borderRadius: 3,
    backgroundColor: '#EAE6DE',
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: Colors.primary,
    borderRadius: 3,
  },
  scrollContent: {
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.lg,
    paddingBottom: Spacing.xxxl,
  },
  title: {
    fontFamily: Typography.fontFamily.brand,
    fontSize: Typography.fontSize.xxl,
    fontWeight: Typography.fontWeight.bold,
    color: Colors.text,
    marginBottom: Spacing.sm,
  },
  subtitle: {
    fontFamily: Typography.fontFamily.sans,
    fontSize: Typography.fontSize.md,
    color: Colors.textSecondary,
    lineHeight: 22,
    marginBottom: Spacing.xl,
  },
  sectionLabel: {
    fontFamily: Typography.fontFamily.sans,
    fontSize: Typography.fontSize.sm,
    fontWeight: Typography.fontWeight.semiBold,
    color: Colors.text,
    marginTop: Spacing.lg,
    marginBottom: Spacing.sm,
  },
  chipGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
  },
  chip: {
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    borderRadius: Radius.full,
    backgroundColor: Colors.card,
    borderWidth: 1,
    borderColor: Colors.borderLight,
  },
  chipSelected: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  chipText: {
    fontFamily: Typography.fontFamily.sans,
    fontSize: Typography.fontSize.sm,
    fontWeight: Typography.fontWeight.medium,
    color: Colors.text,
  },
  chipTextSelected: {
    color: Colors.textLight,
    fontWeight: Typography.fontWeight.semiBold,
  },
  centerBox: {
    paddingVertical: Spacing.xxxl,
    alignItems: 'center',
  },
  errorCard: {
    backgroundColor: '#FEF2F2',
    borderRadius: Radius.lg,
    padding: Spacing.lg,
    alignItems: 'center',
  },
  errorCardText: {
    color: '#B91C1C',
    fontSize: Typography.fontSize.sm,
    marginBottom: Spacing.md,
    textAlign: 'center',
  },
  retryBtn: {
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm,
    borderRadius: Radius.full,
    backgroundColor: Colors.primary,
  },
  retryBtnText: {
    color: Colors.textLight,
    fontWeight: Typography.fontWeight.semiBold,
    fontSize: Typography.fontSize.sm,
  },
  locationRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
    alignItems: 'center',
  },
  locationInput: {
    flex: 1,
    height: 48,
    borderRadius: Radius.lg,
    backgroundColor: Colors.card,
    borderWidth: 1,
    borderColor: Colors.borderLight,
    paddingHorizontal: Spacing.lg,
    fontFamily: Typography.fontFamily.sans,
    fontSize: Typography.fontSize.base,
    color: Colors.text,
  },
  gpsBtn: {
    height: 48,
    paddingHorizontal: Spacing.lg,
    borderRadius: Radius.lg,
    backgroundColor: Colors.primary,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  gpsBtnText: {
    color: Colors.textLight,
    fontWeight: Typography.fontWeight.semiBold,
    fontSize: Typography.fontSize.sm,
  },
  validationBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    backgroundColor: '#FEF2F2',
    borderRadius: Radius.md,
    padding: Spacing.md,
    marginTop: Spacing.xl,
  },
  validationText: {
    flex: 1,
    color: '#B91C1C',
    fontSize: Typography.fontSize.sm,
  },
  footer: {
    paddingHorizontal: Spacing.xl,
    paddingVertical: Spacing.lg,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: Colors.borderLight,
    backgroundColor: Colors.background,
  },
  primaryBtn: {
    height: 52,
    borderRadius: Radius.full,
    backgroundColor: Colors.primary,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  btnDisabled: {
    opacity: 0.65,
  },
  primaryBtnText: {
    color: Colors.textLight,
    fontFamily: Typography.fontFamily.sans,
    fontSize: Typography.fontSize.md,
    fontWeight: Typography.fontWeight.semiBold,
  },
});
