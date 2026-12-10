import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '@/theme/colors';
import { Typography } from '@/theme/typography';
import { Radius } from '@/theme/radius';
import { Spacing } from '@/theme/spacing';
import { SellSwapHeader } from '../components/SellSwapHeader';
import { PhotoUploadSection } from '../components/PhotoUploadSection';
import { FormInputField } from '../components/FormInputField';
import { FormSelectField } from '../components/FormSelectField';
import { SelectionModal } from '../components/SelectionModal';
import { useSellSwapForm } from '../hooks/useSellSwapForm';
import {
  COLORS_LIST,
  CONDITIONS_LIST,
  GENDERS_LIST,
  OCCASIONS_LIST,
  PAKISTAN_CITIES_LIST,
  PATTERNS_LIST,
  SEASONS_LIST,
  SIZES_LIST,
  SLEEVE_LENGTHS_LIST,
} from '../constants/sell-swap.constants';
import {
  ConditionType,
  GenderType,
  OccasionType,
  PatternType,
  SeasonType,
  SleeveLengthType,
} from '../types/sell-swap.types';

export const SellSwapScreen: React.FC = () => {
  const insets = useSafeAreaInsets();
  const [isKeyboardVisible, setIsKeyboardVisible] = useState(false);

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const subShow = Keyboard.addListener(showEvent, () => setIsKeyboardVisible(true));
    const subHide = Keyboard.addListener(hideEvent, () => setIsKeyboardVisible(false));
    return () => {
      subShow.remove();
      subHide.remove();
    };
  }, []);
  const {
    formData,
    categoryOptions,
    activeModal,
    isSubmitting,
    isAnalyzing,
    aiAnalysis,
    aiError,
    updateField,
    handleAddPhoto,
    handleRemovePhoto,
    handleSetCoverPhoto,
    handleAnalyzeWithAI,
    handleOpenModal,
    handleCloseModal,
    handleBack,
    handleSubmit,
  } = useSellSwapForm();

  return (
    <View style={styles.container}>
      <StatusBar style="dark" />
      <SafeAreaView edges={['top']} style={styles.safeArea}>
        {/* Header */}
        <SellSwapHeader onBack={handleBack} />

        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.keyboardContainer}
        >
          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.scrollContent}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="interactive"
            automaticallyAdjustKeyboardInsets
          >
            {/* 1. Photos Card */}
            <View style={styles.sectionCard}>
              <View style={styles.cardHeader}>
                <View style={styles.cardTitleGroup}>
                  <View style={styles.iconBadge}>
                    <Ionicons name="camera-outline" size={16} color={Colors.primary} />
                  </View>
                  <Text style={styles.cardTitle}>Garment Photos</Text>
                </View>
                <View style={styles.countPill}>
                  <Text style={styles.countPillText}>{formData.photos.length} / 5</Text>
                </View>
              </View>
              <PhotoUploadSection
                photos={formData.photos}
                onAddPhoto={handleAddPhoto}
                onRemovePhoto={handleRemovePhoto}
                onSetCoverPhoto={handleSetCoverPhoto}
              />

              {/* AI Feature Extraction Bar */}
              <View style={styles.aiBox}>
                <View style={styles.aiTopRow}>
                  <View style={styles.aiTextWrap}>
                    <View style={styles.aiTitleRow}>
                      <Ionicons name="sparkles" size={14} color={Colors.accent} />
                      <Text style={styles.aiTitle}>AI Feature Extraction</Text>
                    </View>
                    <Text style={styles.aiSubtitle}>
                      {isAnalyzing
                        ? 'Analyzing garment photo & extracting attributes...'
                        : aiAnalysis?.isClothing
                          ? `Detected ${aiAnalysis.productType || aiAnalysis.canonicalCategory || 'Garment'} (${Math.round((aiAnalysis.confidence || 0) * 100)}%) • Review & set Size / Condition`
                          : 'Auto-fill title, category, color, pattern & style from your cover photo, or fill manually below.'}
                    </Text>
                  </View>
                  <TouchableOpacity
                    style={[
                      styles.aiButton,
                      (isAnalyzing || formData.photos.length === 0) && styles.aiButtonDisabled,
                    ]}
                    onPress={() => void handleAnalyzeWithAI()}
                    disabled={isAnalyzing}
                    activeOpacity={0.82}
                  >
                    {isAnalyzing ? (
                      <ActivityIndicator size="small" color={Colors.textLight} />
                    ) : (
                      <>
                        <Ionicons name="sparkles-outline" size={14} color={Colors.textLight} />
                        <Text style={styles.aiButtonText}>
                          {aiAnalysis?.isClothing ? 'Re-Analyze' : 'Analyze AI'}
                        </Text>
                      </>
                    )}
                  </TouchableOpacity>
                </View>

                {aiAnalysis?.isClothing &&
                  (aiAnalysis.confidence || 0) < 0.7 &&
                  Array.isArray(aiAnalysis.top3) &&
                  aiAnalysis.top3.length > 1 ? (
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
                    {aiAnalysis.top3.slice(0, 3).map((item) => {
                      const label = item.product_type
                        .replace(/_/g, ' ')
                        .replace(/\b\w/g, (c) => c.toUpperCase());
                      const isSelected =
                        formData.productType.toLowerCase() === label.toLowerCase();
                      return (
                        <TouchableOpacity
                          key={item.product_type}
                          onPress={() => updateField('productType', label)}
                          style={{
                            paddingHorizontal: 10,
                            paddingVertical: 5,
                            borderRadius: 999,
                            borderWidth: 1,
                            borderColor: isSelected ? Colors.primary : Colors.border,
                            backgroundColor: isSelected ? Colors.primary : 'transparent',
                          }}
                        >
                          <Text
                            style={{
                              fontSize: 12,
                              fontWeight: '600',
                              color: isSelected ? Colors.textLight : Colors.textPrimary,
                            }}
                          >
                            {label} ({Math.round((item.confidence || 0) * 100)}%)
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                ) : null}

                {aiError ? (
                  <Text style={styles.aiErrorText}>{aiError}</Text>
                ) : null}
              </View>
            </View>

            {/* 2. Essential Details Card */}
            <View style={styles.sectionCard}>
              <View style={styles.cardHeader}>
                <View style={styles.cardTitleGroup}>
                  <View style={styles.iconBadge}>
                    <Ionicons name="shirt-outline" size={16} color={Colors.primary} />
                  </View>
                  <Text style={styles.cardTitle}>Item Details</Text>
                </View>
              </View>

              <FormInputField
                label="Item Title"
                value={formData.title}
                onChangeText={(text) => updateField('title', text)}
                placeholder="e.g. Zara Knit Sweater"
                maxLength={150}
              />

              <FormSelectField
                label="Category"
                value={formData.categoryName}
                placeholder="Select category"
                onPress={() => handleOpenModal('category')}
              />

              <FormInputField
                label="Brand"
                value={formData.brand}
                onChangeText={(text) => updateField('brand', text)}
                placeholder="e.g. Zara"
                optional
              />

              <View style={styles.twoColRow}>
                <View style={styles.halfCol}>
                  <FormSelectField
                    label="Size"
                    value={formData.size}
                    placeholder="Select size"
                    onPress={() => handleOpenModal('size')}
                  />
                </View>
                <View style={styles.halfCol}>
                  <FormSelectField
                    label="Gender"
                    value={formData.gender}
                    placeholder="Select gender"
                    onPress={() => handleOpenModal('gender')}
                  />
                </View>
              </View>

              <FormSelectField
                label="Condition"
                value={formData.condition}
                placeholder="Select condition"
                onPress={() => handleOpenModal('condition')}
              />
            </View>

            {/* 3. Style & Attributes Card */}
            <View style={styles.sectionCard}>
              <View style={styles.cardHeader}>
                <View style={styles.cardTitleGroup}>
                  <View style={[styles.iconBadge, { backgroundColor: Colors.accentLight }]}>
                    <Ionicons name="color-palette-outline" size={16} color={Colors.accent} />
                  </View>
                  <Text style={styles.cardTitle}>Style & Attributes</Text>
                </View>
              </View>

              <View style={styles.twoColRow}>
                <View style={styles.halfCol}>
                  <FormSelectField
                    label="Color"
                    value={formData.color}
                    placeholder="Color"
                    onPress={() => handleOpenModal('color')}
                  />
                </View>
                <View style={styles.halfCol}>
                  <FormSelectField
                    label="Sleeve"
                    value={formData.sleeveLength}
                    placeholder="Sleeve"
                    onPress={() => handleOpenModal('sleeveLength')}
                  />
                </View>
              </View>

              <View style={styles.twoColRow}>
                <View style={styles.halfCol}>
                  <FormSelectField
                    label="Pattern"
                    value={formData.pattern}
                    placeholder="Pattern"
                    onPress={() => handleOpenModal('pattern')}
                  />
                </View>
                <View style={styles.halfCol}>
                  <FormSelectField
                    label="Season"
                    value={formData.season}
                    placeholder="Season"
                    onPress={() => handleOpenModal('season')}
                  />
                </View>
              </View>

              <FormSelectField
                label="Occasion"
                value={formData.occasion}
                placeholder="Select occasion"
                onPress={() => handleOpenModal('occasion')}
              />

              <View style={styles.twoColRow}>
                <View style={styles.halfCol}>
                  <FormInputField
                    label="Garment Type"
                    value={formData.productType}
                    onChangeText={(text) => updateField('productType', text)}
                    placeholder="e.g. Kurta, Hoodie"
                    optional
                  />
                </View>
                <View style={styles.halfCol}>
                  <FormInputField
                    label="Length"
                    value={formData.length}
                    onChangeText={(text) => updateField('length', text)}
                    placeholder="e.g. Regular, Long"
                    optional
                  />
                </View>
              </View>

              <View style={styles.twoColRow}>
                <View style={styles.halfCol}>
                  <FormInputField
                    label="Style"
                    value={formData.style}
                    onChangeText={(text) => updateField('style', text)}
                    placeholder="e.g. Casual, Ethnic"
                    optional
                  />
                </View>
                <View style={styles.halfCol}>
                  <FormInputField
                    label="Fit"
                    value={formData.fit}
                    onChangeText={(text) => updateField('fit', text)}
                    placeholder="e.g. Regular, Slim"
                    optional
                  />
                </View>
              </View>

              {/kurta|shalwar|kameez|lehenga|saree|dupatta|abaya|sherwani|traditional|ethnic/i.test(
                `${formData.categoryName} ${formData.productType}`
              ) ? (
                <FormInputField
                  label="Piece Count"
                  value={formData.pieceCount}
                  onChangeText={(text) => updateField('pieceCount', text)}
                  placeholder="e.g. 1 Piece, 2 Piece, 3 Piece"
                  optional
                />
              ) : null}
            </View>

            {/* 4. Location & Description Card */}
            <View style={styles.sectionCard}>
              <View style={styles.cardHeader}>
                <View style={styles.cardTitleGroup}>
                  <View style={styles.iconBadge}>
                    <Ionicons name="location-outline" size={16} color={Colors.primary} />
                  </View>
                  <Text style={styles.cardTitle}>Location & Notes</Text>
                </View>
              </View>

              <FormSelectField
                label="Location (City in Pakistan)"
                value={formData.location}
                placeholder="Select city"
                icon="location-outline"
                onPress={() => handleOpenModal('location')}
              />

              <FormInputField
                label="Description"
                value={formData.description}
                onChangeText={(text) => updateField('description', text)}
                placeholder="Tell us more about your item..."
                multiline
                maxLength={5000}
              />
            </View>

            <View style={{ height: 24 }} />
          </ScrollView>

          {/* Bottom Action Bar (moves smoothly above keyboard) */}
          <View
            style={[
              styles.bottomBar,
              {
                paddingBottom: isKeyboardVisible
                  ? Spacing.sm
                  : Math.max(insets.bottom, 12) + 60,
              },
            ]}
          >
            <TouchableOpacity
              onPress={handleSubmit}
              disabled={isSubmitting}
              style={[
                styles.submitButton,
                isSubmitting && styles.submitButtonDisabled,
              ]}
              activeOpacity={0.85}
              accessibilityRole="button"
              accessibilityLabel="List item"
            >
              {isSubmitting ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Text style={styles.submitButtonText}>List Item</Text>
              )}
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>

        {/* ── Selection Modals for all attributes ── */}
        <SelectionModal
          visible={activeModal === 'category'}
          title="Select Category"
          options={categoryOptions}
          selectedValue={formData.categoryId}
          onSelect={(val, label) => {
            updateField('categoryId', val);
            updateField('categoryName', label || val);
          }}
          onClose={handleCloseModal}
        />

        <SelectionModal
          visible={activeModal === 'size'}
          title="Select Size"
          options={SIZES_LIST}
          selectedValue={formData.size}
          onSelect={(val) => updateField('size', val)}
          onClose={handleCloseModal}
        />

        <SelectionModal
          visible={activeModal === 'gender'}
          title="Select Gender"
          options={GENDERS_LIST}
          selectedValue={formData.gender}
          onSelect={(val) => updateField('gender', val as GenderType)}
          onClose={handleCloseModal}
        />

        <SelectionModal
          visible={activeModal === 'condition'}
          title="Select Condition"
          options={CONDITIONS_LIST}
          selectedValue={formData.condition}
          onSelect={(val) => updateField('condition', val as ConditionType)}
          onClose={handleCloseModal}
        />

        <SelectionModal
          visible={activeModal === 'color'}
          title="Select Color"
          options={COLORS_LIST}
          selectedValue={formData.color}
          onSelect={(val) => updateField('color', val)}
          onClose={handleCloseModal}
          showSearch
        />

        <SelectionModal
          visible={activeModal === 'sleeveLength'}
          title="Select Sleeve Length"
          options={SLEEVE_LENGTHS_LIST}
          selectedValue={formData.sleeveLength}
          onSelect={(val) => updateField('sleeveLength', val as SleeveLengthType)}
          onClose={handleCloseModal}
        />

        <SelectionModal
          visible={activeModal === 'pattern'}
          title="Select Pattern"
          options={PATTERNS_LIST}
          selectedValue={formData.pattern}
          onSelect={(val) => updateField('pattern', val as PatternType)}
          onClose={handleCloseModal}
        />

        <SelectionModal
          visible={activeModal === 'occasion'}
          title="Select Occasion"
          options={OCCASIONS_LIST}
          selectedValue={formData.occasion}
          onSelect={(val) => updateField('occasion', val as OccasionType)}
          onClose={handleCloseModal}
        />

        <SelectionModal
          visible={activeModal === 'season'}
          title="Select Season"
          options={SEASONS_LIST}
          selectedValue={formData.season}
          onSelect={(val) => updateField('season', val as SeasonType)}
          onClose={handleCloseModal}
        />

        <SelectionModal
          visible={activeModal === 'location'}
          title="Select Location (City)"
          options={PAKISTAN_CITIES_LIST}
          selectedValue={formData.location}
          onSelect={(val) => updateField('location', val)}
          onClose={handleCloseModal}
          showSearch
        />
      </SafeAreaView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  safeArea: {
    flex: 1,
  },
  keyboardContainer: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.sm,
  },
  sectionCard: {
    backgroundColor: Colors.card,
    borderRadius: Radius.xl,
    padding: Spacing.lg,
    borderWidth: 1,
    borderColor: Colors.borderLight,
    marginBottom: Spacing.md,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.03,
    shadowRadius: 6,
    elevation: 1,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: Spacing.md,
  },
  aiBox: {
    marginTop: Spacing.md,
    padding: Spacing.md,
    borderRadius: Radius.lg,
    backgroundColor: Colors.accentLight,
    borderWidth: 1,
    borderColor: '#EAD7B7',
  },
  aiTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  aiTextWrap: {
    flex: 1,
  },
  aiTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  aiTitle: {
    fontFamily: Typography.fontFamily.sans,
    fontSize: Typography.fontSize.xs,
    fontWeight: Typography.fontWeight.bold,
    color: Colors.text,
  },
  aiSubtitle: {
    fontFamily: Typography.fontFamily.sans,
    fontSize: 11,
    color: Colors.textSecondary,
    marginTop: 2,
    lineHeight: 15,
  },
  aiButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: Colors.primary,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderRadius: Radius.full,
  },
  aiButtonDisabled: {
    opacity: 0.55,
  },
  aiButtonText: {
    fontFamily: Typography.fontFamily.sans,
    fontSize: Typography.fontSize.xs,
    fontWeight: Typography.fontWeight.bold,
    color: Colors.textLight,
  },
  aiErrorText: {
    fontFamily: Typography.fontFamily.sans,
    fontSize: 11,
    color: '#B91C1C',
    marginTop: Spacing.xs,
  },
  cardTitleGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  iconBadge: {
    width: 30,
    height: 30,
    borderRadius: 10,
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
  countPill: {
    paddingHorizontal: Spacing.sm + 2,
    paddingVertical: 3,
    borderRadius: Radius.full,
    backgroundColor: Colors.primaryLight,
  },
  countPillText: {
    fontSize: Typography.fontSize.xs,
    fontWeight: Typography.fontWeight.bold,
    color: Colors.primary,
  },
  twoColRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  halfCol: {
    flex: 1,
  },
  bottomBar: {
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.sm,
    backgroundColor: Colors.background,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: Colors.borderLight,
  },
  submitButton: {
    height: 52,
    borderRadius: Radius.full,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: Colors.primaryDark,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.2,
    shadowRadius: 6,
    elevation: 3,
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
    letterSpacing: 0.2,
  },
});
