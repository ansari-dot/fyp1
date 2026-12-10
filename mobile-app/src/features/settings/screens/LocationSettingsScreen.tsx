import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Linking,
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
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { LocationPickerModal } from '@/components/LocationPickerModal';
import { PAKISTAN_CITIES, RADIUS_PRESETS } from '@/services/location/locationService';
import { useLocationStore } from '@/services/location/locationStore';
import { SettingsHeader } from '../components/SettingsHeader';
import { Colors } from '@/theme/colors';
import { Radius } from '@/theme/radius';
import { Spacing } from '@/theme/spacing';
import { Typography } from '@/theme/typography';

const QUICK_CITIES = PAKISTAN_CITIES.slice(0, 6);

export const LocationSettingsScreen: React.FC = () => {
  const router = useRouter();
  const locationName = useLocationStore((s) => s.locationName);
  const latitude = useLocationStore((s) => s.latitude);
  const longitude = useLocationStore((s) => s.longitude);
  const locationSource = useLocationStore((s) => s.locationSource);
  const radiusKm = useLocationStore((s) => s.radiusKm);
  const isLocating = useLocationStore((s) => s.isLocating);
  const isSaving = useLocationStore((s) => s.isSaving);
  const useCurrentGpsLocation = useLocationStore((s) => s.useCurrentGpsLocation);
  const setManualLocation = useLocationStore((s) => s.setManualLocation);
  const setRadiusKm = useLocationStore((s) => s.setRadiusKm);

  const [isPickerVisible, setIsPickerVisible] = useState(false);
  const [customRadius, setCustomRadius] = useState('');

  const handleUseGps = async () => {
    const res = await useCurrentGpsLocation({ syncBackend: true });
    if (res.ok) {
      Alert.alert('Location Updated', 'Your current GPS location has been saved.');
      return;
    }

    if (res.status === 'services_disabled' || res.status === 'denied') {
      Alert.alert(
        res.status === 'services_disabled' ? 'Location Services Off' : 'Location Permission Denied',
        res.message || 'Enable GPS in Settings or choose a city manually.',
        [
          { text: 'Choose City Manually', onPress: () => setIsPickerVisible(true) },
          { text: 'Open Settings', onPress: () => void Linking.openSettings() },
          { text: 'Cancel', style: 'cancel' },
        ]
      );
    } else if (res.message) {
      Alert.alert('GPS Unavailable', res.message);
    }
  };

  const handleQuickCity = async (name: string, lat: number, lng: number) => {
    try {
      await setManualLocation(name, lat, lng, true);
    } catch (err: any) {
      Alert.alert('Save Failed', err?.message || 'Unable to set city.');
    }
  };

  const handleSelectRadius = async (km: number) => {
    try {
      await setRadiusKm(km, true);
    } catch (err: any) {
      Alert.alert('Save Failed', err?.message || 'Unable to save radius preference.');
    }
  };

  const handleSaveCustomRadius = async () => {
    const parsed = parseInt(customRadius.trim(), 10);
    if (!Number.isFinite(parsed) || parsed < 1 || parsed > 500) {
      Alert.alert('Invalid Radius', 'Enter a radius between 1 and 500 km.');
      return;
    }
    try {
      await setRadiusKm(parsed, true);
      setCustomRadius('');
      Alert.alert('Radius Saved', `Search radius updated to ${parsed} km.`);
    } catch (err: any) {
      Alert.alert('Save Failed', err?.message || 'Unable to save radius.');
    }
  };

  const hasCoords = typeof latitude === 'number' && typeof longitude === 'number';

  return (
    <View style={styles.container}>
      <StatusBar style="dark" />
      <SafeAreaView edges={['top']} style={styles.safeArea}>
        <SettingsHeader
          title="Location & Radius"
          onBack={() => (router.canGoBack() ? router.back() : router.replace('/settings'))}
        />

        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.safeArea}
        >
        <ScrollView
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
          automaticallyAdjustKeyboardInsets
        >
          {/* Hero Card: Active Location */}
          <View style={styles.heroCard}>
            <View style={styles.heroTopRow}>
              <View style={styles.heroIconWrap}>
                <Ionicons
                  name={locationSource === 'gps' ? 'navigate' : 'location'}
                  size={22}
                  color={Colors.primary}
                />
              </View>
              <View style={styles.sourcePill}>
                <View
                  style={[
                    styles.sourceDot,
                    { backgroundColor: hasCoords ? '#16A34A' : Colors.accent },
                  ]}
                />
                <Text style={styles.sourcePillText}>
                  {hasCoords
                    ? locationSource === 'gps'
                      ? 'GPS Active'
                      : 'Manual City'
                    : 'Not Set'}
                </Text>
              </View>
            </View>

            <Text style={styles.heroCity}>{locationName || 'Choose your swap area'}</Text>
            <Text style={styles.heroMeta}>
              {hasCoords
                ? `Discovering swaps within ${radiusKm} km of ${locationName || 'your center'}`
                : 'Enable GPS or pick a city below to unlock nearby swap discovery.'}
            </Text>

            <View style={styles.heroActions}>
              <TouchableOpacity
                style={styles.primaryBtn}
                onPress={() => void handleUseGps()}
                disabled={isLocating}
                activeOpacity={0.85}
              >
                {isLocating ? (
                  <ActivityIndicator size="small" color={Colors.textLight} />
                ) : (
                  <Ionicons name="navigate-outline" size={16} color={Colors.textLight} />
                )}
                <Text style={styles.primaryBtnText}>
                  {isLocating ? 'Detecting...' : 'Use Current GPS'}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.secondaryBtn}
                onPress={() => setIsPickerVisible(true)}
                activeOpacity={0.8}
              >
                <Ionicons name="search-outline" size={16} color={Colors.primary} />
                <Text style={styles.secondaryBtnText}>Search City</Text>
              </TouchableOpacity>
            </View>
          </View>

          {/* Search Radius Card */}
          <View style={styles.card}>
            <View style={styles.cardHeaderRow}>
              <View style={styles.cardTitleGroup}>
                <View style={styles.smallIconBadge}>
                  <Ionicons name="radio-outline" size={16} color={Colors.primary} />
                </View>
                <Text style={styles.cardTitle}>Search Radius</Text>
              </View>
              <View style={styles.radiusBadge}>
                <Text style={styles.radiusBadgeText}>{radiusKm} km</Text>
              </View>
            </View>

            <Text style={styles.helperText}>
              Adjust how far around your selected city to include available swaps.
            </Text>

            <View style={styles.chipsRow}>
              {RADIUS_PRESETS.map((km) => {
                const active = radiusKm === km;
                return (
                  <TouchableOpacity
                    key={km}
                    style={[styles.chip, active && styles.chipActive]}
                    onPress={() => void handleSelectRadius(km)}
                    disabled={isSaving}
                    activeOpacity={0.75}
                  >
                    <Text style={[styles.chipText, active && styles.chipTextActive]}>
                      {km} km
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <View style={styles.customRow}>
              <TextInput
                style={styles.customInput}
                value={customRadius}
                onChangeText={setCustomRadius}
                placeholder="Custom distance (1 - 500 km)"
                placeholderTextColor={Colors.textMuted}
                keyboardType="number-pad"
                maxLength={3}
              />
              <TouchableOpacity
                style={styles.saveCustomBtn}
                onPress={() => void handleSaveCustomRadius()}
                disabled={isSaving}
                activeOpacity={0.8}
              >
                <Text style={styles.saveCustomText}>Apply</Text>
              </TouchableOpacity>
            </View>
          </View>

          {/* Quick Cities Card */}
          <View style={styles.card}>
            <View style={styles.cardHeaderRow}>
              <View style={styles.cardTitleGroup}>
                <View style={[styles.smallIconBadge, { backgroundColor: Colors.accentLight }]}>
                  <Ionicons name="map-outline" size={16} color={Colors.accent} />
                </View>
                <Text style={styles.cardTitle}>Popular Cities</Text>
              </View>
              <TouchableOpacity onPress={() => setIsPickerVisible(true)}>
                <Text style={styles.seeAllLink}>See all →</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.cityGrid}>
              {QUICK_CITIES.map((city) => {
                const active =
                  locationSource === 'manual' &&
                  locationName?.toLowerCase() === city.name.toLowerCase();
                return (
                  <TouchableOpacity
                    key={city.name}
                    style={[styles.cityChip, active && styles.cityChipActive]}
                    onPress={() => void handleQuickCity(city.name, city.lat, city.lng)}
                    activeOpacity={0.75}
                  >
                    <Ionicons
                      name={active ? 'checkmark-circle' : 'location-outline'}
                      size={14}
                      color={active ? Colors.textLight : Colors.primary}
                    />
                    <Text style={[styles.cityChipText, active && styles.cityChipTextActive]}>
                      {city.name}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        </ScrollView>
        </KeyboardAvoidingView>

        <LocationPickerModal
          visible={isPickerVisible}
          onClose={() => setIsPickerVisible(false)}
          showRadiusSelector={false}
        />
      </SafeAreaView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  safeArea: { flex: 1 },
  content: { padding: Spacing.xl, gap: Spacing.lg, paddingBottom: 110 },
  heroCard: {
    backgroundColor: Colors.card,
    borderRadius: Radius.xl,
    padding: Spacing.xl,
    borderWidth: 1,
    borderColor: Colors.borderLight,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 10,
    elevation: 2,
  },
  heroTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.md,
  },
  heroIconWrap: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: Colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sourcePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: Spacing.md,
    paddingVertical: 5,
    borderRadius: Radius.full,
    backgroundColor: Colors.cardSubtle,
  },
  sourceDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  sourcePillText: {
    fontSize: Typography.fontSize.xs,
    fontWeight: Typography.fontWeight.semiBold,
    color: Colors.text,
  },
  heroCity: {
    fontFamily: Typography.fontFamily.brand,
    fontSize: Typography.fontSize.xxl,
    fontWeight: Typography.fontWeight.bold,
    color: Colors.text,
    marginBottom: 4,
  },
  heroMeta: {
    fontSize: Typography.fontSize.sm,
    color: Colors.textSecondary,
    lineHeight: 20,
    marginBottom: Spacing.lg,
  },
  heroActions: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  primaryBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: Colors.primary,
    paddingVertical: Spacing.md,
    borderRadius: Radius.full,
  },
  primaryBtnText: {
    color: Colors.textLight,
    fontSize: Typography.fontSize.sm,
    fontWeight: Typography.fontWeight.semiBold,
  },
  secondaryBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: Colors.primaryLight,
    paddingVertical: Spacing.md,
    borderRadius: Radius.full,
  },
  secondaryBtnText: {
    color: Colors.primary,
    fontSize: Typography.fontSize.sm,
    fontWeight: Typography.fontWeight.semiBold,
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
  cardHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.sm,
  },
  cardTitleGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  smallIconBadge: {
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
  radiusBadge: {
    paddingHorizontal: Spacing.md,
    paddingVertical: 4,
    borderRadius: Radius.full,
    backgroundColor: Colors.primaryLight,
  },
  radiusBadgeText: {
    fontSize: Typography.fontSize.sm,
    fontWeight: Typography.fontWeight.bold,
    color: Colors.primary,
  },
  helperText: {
    fontSize: Typography.fontSize.xs,
    color: Colors.textSecondary,
    lineHeight: 18,
    marginBottom: Spacing.md,
  },
  chipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
    marginBottom: Spacing.md,
  },
  chip: {
    paddingHorizontal: Spacing.md + 2,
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
    fontSize: Typography.fontSize.sm,
    fontWeight: Typography.fontWeight.semiBold,
    color: Colors.text,
  },
  chipTextActive: {
    color: Colors.textLight,
  },
  customRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
    alignItems: 'center',
  },
  customInput: {
    flex: 1,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm + 2,
    fontSize: Typography.fontSize.sm,
    color: Colors.text,
    backgroundColor: Colors.background,
  },
  saveCustomBtn: {
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm + 3,
    borderRadius: Radius.md,
    backgroundColor: Colors.primary,
  },
  saveCustomText: {
    color: Colors.textLight,
    fontSize: Typography.fontSize.sm,
    fontWeight: Typography.fontWeight.semiBold,
  },
  seeAllLink: {
    fontSize: Typography.fontSize.xs,
    fontWeight: Typography.fontWeight.semiBold,
    color: Colors.primary,
  },
  cityGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
    marginTop: Spacing.xs,
  },
  cityChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderRadius: Radius.full,
    backgroundColor: Colors.cardSubtle,
    borderWidth: 1,
    borderColor: Colors.borderLight,
  },
  cityChipActive: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  cityChipText: {
    fontSize: Typography.fontSize.xs + 1,
    fontWeight: Typography.fontWeight.medium,
    color: Colors.text,
  },
  cityChipTextActive: {
    color: Colors.textLight,
    fontWeight: Typography.fontWeight.semiBold,
  },
});
