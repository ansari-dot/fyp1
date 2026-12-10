import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Linking,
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
import { Ionicons } from '@expo/vector-icons';
import {
  ALL_PAKISTAN_PRESET,
  CityPreset,
  DEFAULT_COUNTRY,
  geocodeCityName,
  PAKISTAN_PROVINCES,
  RADIUS_PRESETS,
  searchCities,
} from '@/services/location/locationService';
import { useLocationStore } from '@/services/location/locationStore';
import { Colors } from '@/theme/colors';
import { Radius } from '@/theme/radius';
import { Spacing } from '@/theme/spacing';
import { Typography } from '@/theme/typography';

interface LocationPickerModalProps {
  visible: boolean;
  onClose: () => void;
  showRadiusSelector?: boolean;
  onLocationUpdated?: () => void;
}

export const LocationPickerModal: React.FC<LocationPickerModalProps> = ({
  visible,
  onClose,
  showRadiusSelector = false,
  onLocationUpdated,
}) => {
  const locationName = useLocationStore((s) => s.locationName);
  const locationSource = useLocationStore((s) => s.locationSource);
  const radiusKm = useLocationStore((s) => s.radiusKm);
  const isLocating = useLocationStore((s) => s.isLocating);
  const useCurrentGpsLocation = useLocationStore((s) => s.useCurrentGpsLocation);
  const setManualLocation = useLocationStore((s) => s.setManualLocation);
  const setRadiusKm = useLocationStore((s) => s.setRadiusKm);

  const [selectedCountry] = useState<string>(DEFAULT_COUNTRY);
  const [selectedProvince, setSelectedProvince] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [customRadiusInput, setCustomRadiusInput] = useState('');
  const [isGeocoding, setIsGeocoding] = useState(false);

  const filteredCities = useMemo(
    () => searchCities(query, selectedCountry, selectedProvince),
    [query, selectedCountry, selectedProvince]
  );

  const handleSelectWholePakistan = async () => {
    try {
      await setManualLocation(
        ALL_PAKISTAN_PRESET.name,
        ALL_PAKISTAN_PRESET.lat,
        ALL_PAKISTAN_PRESET.lng,
        true
      );
      await setRadiusKm(ALL_PAKISTAN_PRESET.radiusKm, true);
      setQuery('');
      onLocationUpdated?.();
      onClose();
    } catch (err: any) {
      Alert.alert('Location Error', err?.message || 'Could not set Pakistan location.');
    }
  };

  const handleUseGps = async () => {
    const res = await useCurrentGpsLocation({ syncBackend: true });
    if (res.ok) {
      onLocationUpdated?.();
      onClose();
      return;
    }

    if (res.status === 'services_disabled' || res.status === 'denied') {
      Alert.alert(
        res.status === 'services_disabled' ? 'Location Services Off' : 'Location Permission Denied',
        res.message || 'Please enable location access in Settings or select your city manually below.',
        [
          { text: 'Select City Manually', style: 'cancel' },
          { text: 'Open Settings', onPress: () => void Linking.openSettings() },
        ]
      );
    } else if (res.message) {
      Alert.alert('GPS Unavailable', res.message);
    }
  };

  const handleSelectCity = async (city: CityPreset) => {
    try {
      await setManualLocation(city.name, city.lat, city.lng, true);
      setQuery('');
      onLocationUpdated?.();
      onClose();
    } catch (err: any) {
      Alert.alert('Location Error', err?.message || 'Could not save selected city.');
    }
  };

  const handleSearchCustomCity = async () => {
    const trimmed = query.trim();
    if (trimmed.length < 2) return;
    setIsGeocoding(true);
    try {
      const geo = await geocodeCityName(trimmed);
      if (!geo) {
        Alert.alert(
          'City Not Found',
          'Could not find coordinates for that place. Please pick a city from the list below.'
        );
        return;
      }
      await setManualLocation(geo.label, geo.coords.lat, geo.coords.lng, true);
      setQuery('');
      onLocationUpdated?.();
      onClose();
    } catch (err: any) {
      Alert.alert('Location Error', err?.message || 'Unable to set custom location.');
    } finally {
      setIsGeocoding(false);
    }
  };

  const handleSelectRadius = async (km: number) => {
    await setRadiusKm(km, true);
    onLocationUpdated?.();
  };

  const handleApplyCustomRadius = async () => {
    const parsed = parseInt(customRadiusInput.trim(), 10);
    if (!Number.isFinite(parsed) || parsed < 1 || parsed > 500) {
      Alert.alert('Invalid Radius', 'Please enter a radius between 1 and 500 km.');
      return;
    }
    await setRadiusKm(parsed, true);
    setCustomRadiusInput('');
    onLocationUpdated?.();
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={{ flex: 1 }}
      >
      <TouchableWithoutFeedback onPress={onClose}>
        <View style={styles.backdrop}>
          <TouchableWithoutFeedback>
            <View style={styles.sheet}>
              <View style={styles.header}>
                <View>
                  <Text style={styles.title}>Select Location</Text>
                  <Text style={styles.subtitle}>
                    {locationName
                      ? `Current: ${locationName} (${locationSource === 'gps' ? 'GPS' : 'Manual'})`
                      : 'No location set yet'}
                  </Text>
                </View>
                <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
                  <Ionicons name="close" size={22} color={Colors.text} />
                </TouchableOpacity>
              </View>

              <FlatList
                data={filteredCities}
                keyExtractor={(city) => `${city.name}-${city.province}`}
                style={styles.body}
                contentContainerStyle={styles.listContent}
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
                initialNumToRender={15}
                maxToRenderPerBatch={20}
                windowSize={5}
                ListHeaderComponent={
                  <>
                    <TouchableOpacity
                      style={styles.gpsButton}
                      onPress={() => void handleUseGps()}
                      disabled={isLocating}
                      activeOpacity={0.8}
                    >
                      {isLocating ? (
                        <ActivityIndicator size="small" color={Colors.textLight} />
                      ) : (
                        <Ionicons name="navigate" size={18} color={Colors.textLight} />
                      )}
                      <Text style={styles.gpsButtonText}>
                        {isLocating ? 'Detecting GPS location...' : 'Use Current GPS Location'}
                      </Text>
                    </TouchableOpacity>

                    {showRadiusSelector && (
                      <View style={styles.section}>
                        <Text style={styles.sectionTitle}>Search Radius ({radiusKm} km)</Text>
                        <View style={styles.radiusChips}>
                          {RADIUS_PRESETS.map((km) => {
                            const active = radiusKm === km;
                            return (
                              <TouchableOpacity
                                key={km}
                                style={[styles.chip, active && styles.chipActive]}
                                onPress={() => void handleSelectRadius(km)}
                              >
                                <Text style={[styles.chipText, active && styles.chipTextActive]}>
                                  {km} km
                                </Text>
                              </TouchableOpacity>
                            );
                          })}
                        </View>
                        <View style={styles.customRadiusRow}>
                          <TextInput
                            style={styles.customRadiusInput}
                            value={customRadiusInput}
                            onChangeText={setCustomRadiusInput}
                            placeholder="Custom km (1 - 500)"
                            placeholderTextColor={Colors.textMuted}
                            keyboardType="number-pad"
                            maxLength={3}
                          />
                          <TouchableOpacity
                            style={styles.customRadiusBtn}
                            onPress={() => void handleApplyCustomRadius()}
                          >
                            <Text style={styles.customRadiusBtnText}>Set</Text>
                          </TouchableOpacity>
                        </View>
                      </View>
                    )}

                    <View style={styles.citySectionHeader}>
                      <View style={styles.sectionHeaderRow}>
                        <Text style={styles.sectionTitle}>
                          Choose City ({filteredCities.length})
                        </Text>
                        <View style={styles.countryBadge}>
                          <Ionicons name="globe-outline" size={12} color={Colors.primary} />
                          <Text style={styles.countryBadgeText}>{selectedCountry}</Text>
                        </View>
                      </View>

                      <ScrollView
                        horizontal
                        showsHorizontalScrollIndicator={false}
                        contentContainerStyle={styles.provinceChipsRow}
                        keyboardShouldPersistTaps="handled"
                      >
                        {[
                          { label: 'All Pakistan', value: null },
                          ...PAKISTAN_PROVINCES.map((p) => ({
                            label:
                              p === 'Khyber Pakhtunkhwa'
                                ? 'KPK'
                                : p === 'Islamabad Capital Territory'
                                  ? 'Islamabad'
                                  : p === 'Azad Jammu & Kashmir'
                                    ? 'AJK'
                                    : p === 'Gilgit-Baltistan'
                                      ? 'GB'
                                      : p,
                            value: p,
                          })),
                        ].map((item) => {
                          const active = selectedProvince === item.value;
                          return (
                            <TouchableOpacity
                              key={item.label}
                              style={[styles.provinceChip, active && styles.provinceChipActive]}
                              onPress={() => setSelectedProvince(item.value)}
                              activeOpacity={0.75}
                            >
                              <Text
                                style={[
                                  styles.provinceChipText,
                                  active && styles.provinceChipTextActive,
                                ]}
                              >
                                {item.label}
                              </Text>
                            </TouchableOpacity>
                          );
                        })}
                      </ScrollView>

                      <View style={styles.searchRow}>
                        <Ionicons name="search-outline" size={18} color={Colors.textMuted} />
                        <TextInput
                          style={styles.searchInput}
                          value={query}
                          onChangeText={setQuery}
                          placeholder="Search any city in Pakistan (e.g. Abbottabad, Swat)..."
                          placeholderTextColor={Colors.textMuted}
                          returnKeyType="search"
                          onSubmitEditing={() => void handleSearchCustomCity()}
                        />
                        {query.length > 0 && !isGeocoding && (
                          <TouchableOpacity
                            onPress={() => setQuery('')}
                            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                            accessibilityLabel="Clear city search"
                          >
                            <Ionicons name="close-circle" size={17} color={Colors.textMuted} />
                          </TouchableOpacity>
                        )}
                        {query.trim().length > 1 && (
                          <TouchableOpacity
                            onPress={() => void handleSearchCustomCity()}
                            disabled={isGeocoding}
                          >
                            {isGeocoding ? (
                              <ActivityIndicator size="small" color={Colors.primary} />
                            ) : (
                              <Text style={styles.lookupText}>Find</Text>
                            )}
                          </TouchableOpacity>
                        )}
                      </View>

                      {!selectedProvince && !query.trim() && (
                        <TouchableOpacity
                          style={[
                            styles.wholePakistanRow,
                            locationSource === 'manual' &&
                              locationName === ALL_PAKISTAN_PRESET.name &&
                              styles.cityRowActive,
                          ]}
                          onPress={() => void handleSelectWholePakistan()}
                          activeOpacity={0.8}
                        >
                          <View style={styles.cityLeft}>
                            <Ionicons name="map-outline" size={18} color={Colors.primary} />
                            <View style={styles.cityTextWrap}>
                              <Text style={[styles.cityName, styles.wholePakistanTitle]}>
                                All Pakistan (Whole Country)
                              </Text>
                              <Text style={styles.cityProvince}>
                                Browse swaps across all cities • 500 km radius
                              </Text>
                            </View>
                          </View>
                          {locationSource === 'manual' &&
                            locationName === ALL_PAKISTAN_PRESET.name && (
                              <Ionicons name="checkmark-circle" size={18} color={Colors.primary} />
                            )}
                        </TouchableOpacity>
                      )}
                    </View>
                  </>
                }
                renderItem={({ item: city }) => {
                  const isCurrent =
                    locationSource === 'manual' &&
                    locationName?.toLowerCase() === city.name.toLowerCase();
                  return (
                    <TouchableOpacity
                      style={[styles.cityRow, isCurrent && styles.cityRowActive]}
                      onPress={() => void handleSelectCity(city)}
                    >
                      <View style={styles.cityLeft}>
                        <Ionicons
                          name="location-outline"
                          size={18}
                          color={isCurrent ? Colors.primary : Colors.textSecondary}
                        />
                        <View style={styles.cityTextWrap}>
                          <Text
                            style={[styles.cityName, isCurrent && styles.cityNameActive]}
                            numberOfLines={1}
                          >
                            {city.name},{' '}
                            <Text style={styles.cityProvince}>{city.province}</Text>
                          </Text>
                        </View>
                      </View>
                      {isCurrent && (
                        <Ionicons name="checkmark-circle" size={18} color={Colors.primary} />
                      )}
                    </TouchableOpacity>
                  );
                }}
                ListEmptyComponent={
                  <View style={styles.emptyCityState}>
                    <Text style={styles.emptyCityText}>
                      No directory match. Tap &ldquo;Find&rdquo; above to look up &ldquo;{query.trim()}&rdquo;.
                    </Text>
                  </View>
                }
              />
            </View>
          </TouchableWithoutFeedback>
        </View>
      </TouchableWithoutFeedback>
      </KeyboardAvoidingView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: Colors.card,
    borderTopLeftRadius: Radius.xxl,
    borderTopRightRadius: Radius.xxl,
    maxHeight: '82%',
    paddingBottom: Spacing.xxl,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.lg,
    paddingBottom: Spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderLight,
  },
  title: {
    fontFamily: Typography.fontFamily.brand,
    fontSize: Typography.fontSize.lg,
    fontWeight: Typography.fontWeight.bold,
    color: Colors.text,
  },
  subtitle: {
    fontSize: Typography.fontSize.xs,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  closeBtn: {
    padding: Spacing.xs,
  },
  body: {
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.md,
  },
  listContent: {
    paddingBottom: Spacing.lg,
  },
  citySectionHeader: {
    marginBottom: Spacing.xs,
  },
  provinceChipsRow: {
    gap: Spacing.xs + 2,
    paddingBottom: Spacing.sm,
  },
  provinceChip: {
    paddingHorizontal: Spacing.md,
    paddingVertical: 6,
    borderRadius: Radius.full,
    backgroundColor: Colors.cardSubtle,
    borderWidth: 1,
    borderColor: Colors.borderLight,
  },
  provinceChipActive: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  provinceChipText: {
    fontSize: Typography.fontSize.xs,
    fontWeight: Typography.fontWeight.medium,
    color: Colors.text,
  },
  provinceChipTextActive: {
    color: Colors.textLight,
    fontWeight: Typography.fontWeight.semiBold,
  },
  wholePakistanRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm + 2,
    marginBottom: Spacing.xs,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Colors.primaryLight,
    backgroundColor: Colors.primaryLight,
  },
  wholePakistanTitle: {
    color: Colors.primary,
    fontWeight: Typography.fontWeight.bold,
  },
  gpsButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
    backgroundColor: Colors.primary,
    paddingVertical: Spacing.md,
    borderRadius: Radius.full,
    marginBottom: Spacing.lg,
  },
  gpsButtonText: {
    color: Colors.textLight,
    fontSize: Typography.fontSize.sm,
    fontWeight: Typography.fontWeight.semiBold,
  },
  section: {
    marginBottom: Spacing.lg,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: Spacing.sm,
  },
  sectionTitle: {
    fontSize: Typography.fontSize.xs,
    fontWeight: Typography.fontWeight.bold,
    color: Colors.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.7,
    marginBottom: Spacing.sm,
  },
  countryBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 3,
    borderRadius: Radius.full,
    backgroundColor: Colors.cardSubtle,
    borderWidth: 1,
    borderColor: Colors.borderLight,
  },
  countryBadgeText: {
    fontSize: Typography.fontSize.xs,
    fontWeight: Typography.fontWeight.semiBold,
    color: Colors.primary,
  },
  radiusChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
    marginBottom: Spacing.sm,
  },
  chip: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs + 2,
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
    fontSize: Typography.fontSize.xs,
    fontWeight: Typography.fontWeight.medium,
    color: Colors.text,
  },
  chipTextActive: {
    color: Colors.textLight,
  },
  customRadiusRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
    alignItems: 'center',
  },
  customRadiusInput: {
    flex: 1,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs + 2,
    fontSize: Typography.fontSize.sm,
    color: Colors.text,
    backgroundColor: Colors.background,
  },
  customRadiusBtn: {
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm,
    borderRadius: Radius.md,
    backgroundColor: Colors.cardSubtle,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  customRadiusBtnText: {
    fontSize: Typography.fontSize.sm,
    fontWeight: Typography.fontWeight.semiBold,
    color: Colors.primary,
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs + 2,
    marginBottom: Spacing.sm,
    backgroundColor: Colors.background,
  },
  searchInput: {
    flex: 1,
    fontSize: Typography.fontSize.sm,
    color: Colors.text,
    paddingVertical: 4,
  },
  lookupText: {
    fontSize: Typography.fontSize.xs,
    fontWeight: Typography.fontWeight.semiBold,
    color: Colors.primary,
  },
  cityList: {
    maxHeight: 280,
    borderWidth: 1,
    borderColor: Colors.borderLight,
    borderRadius: Radius.lg,
    overflow: 'hidden',
  },
  cityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderLight,
    backgroundColor: Colors.card,
  },
  cityRowActive: {
    backgroundColor: Colors.cardSubtle,
  },
  cityLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    flex: 1,
    marginRight: Spacing.sm,
  },
  cityTextWrap: {
    flex: 1,
  },
  cityName: {
    fontSize: Typography.fontSize.sm,
    color: Colors.text,
    fontWeight: Typography.fontWeight.medium,
  },
  cityNameActive: {
    color: Colors.primary,
    fontWeight: Typography.fontWeight.bold,
  },
  cityProvince: {
    fontSize: Typography.fontSize.xs,
    color: Colors.textSecondary,
    fontWeight: Typography.fontWeight.regular,
  },
  emptyCityState: {
    padding: Spacing.lg,
    alignItems: 'center',
  },
  emptyCityText: {
    fontSize: Typography.fontSize.xs,
    color: Colors.textSecondary,
    textAlign: 'center',
  },
});
