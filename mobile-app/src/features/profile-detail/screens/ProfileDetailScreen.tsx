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
import * as ImagePicker from 'expo-image-picker';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { apiClient } from '@/services/api/apiClient';
import { FALLBACK_AVATAR_IMAGE, resolveImageSource } from '@/services/api/itemMapper';
import { findCityPreset } from '@/services/location/locationService';
import { useAuthStore } from '@/features/auth/store/auth.store';
import { queryClient, queryKeys } from '@/services/query/queryClient';
import { AuthUser } from '@/features/auth/types/auth.types';
import { appActionSheet, appDialog } from '@/components/OverlayProvider';
import { Colors } from '@/theme/colors';
import { Typography } from '@/theme/typography';
import { Radius } from '@/theme/radius';
import { Spacing } from '@/theme/spacing';

export const ProfileDetailScreen: React.FC = () => {
  const router = useRouter();
  const authUser = useAuthStore((s) => s.user);
  const setUser = useAuthStore((s) => s.setUser);

  const [name, setName] = useState(authUser?.name || '');
  const [bio, setBio] = useState(authUser?.bio || '');
  const [phone, setPhone] = useState(authUser?.phone || '');
  const [location, setLocation] = useState(authUser?.location || 'Islamabad');
  const [isSaving, setIsSaving] = useState(false);
  const [isUploadingPhoto, setIsUploadingPhoto] = useState(false);

  useEffect(() => {
    apiClient
      .get<AuthUser>('/users/me')
      .then((fresh) => {
        setUser(fresh);
        setName(fresh.name || '');
        setBio(fresh.bio || '');
        setPhone(fresh.phone || '');
        setLocation(fresh.location || 'Islamabad');
      })
      .catch(() => {});
  }, [setUser]);

  const username = authUser?.email ? `@${authUser.email.split('@')[0]}` : '';
  const avatarSource = resolveImageSource(authUser?.profileImage, FALLBACK_AVATAR_IMAGE);
  const swapsCount = Number(authUser?.stats?.completedSwaps ?? 0);
  const listingsCount = Number(authUser?.stats?.activeListings ?? 0);
  const ratingLabel = authUser?.stats?.avgRating ? String(authUser.stats.avgRating) : 'N/A';
  const preferredSizes = authUser?.preferences?.preferredSizes || [];

  const handleBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/profile');
    }
  };

  const handleSave = async () => {
    if (isSaving) return;
    const trimmedName = name.trim();
    if (trimmedName.length < 2) {
      Alert.alert('Invalid Name', 'Please enter your full name (at least 2 characters).');
      return;
    }

    setIsSaving(true);
    try {
      const trimmedLocation = location.trim();
      const locationChanged = trimmedLocation !== (authUser?.location || '').trim();
      const matchedCity = locationChanged ? findCityPreset(trimmedLocation) : null;
      const updated = await apiClient.put<AuthUser>('/users/me', {
        name: trimmedName,
        bio: bio.trim(),
        phone: phone.trim(),
        location: trimmedLocation || 'Islamabad',
        ...(matchedCity
          ? {
              latitude: matchedCity.lat,
              longitude: matchedCity.lng,
              locationSource: 'manual',
            }
          : {}),
      });
      setUser(updated);
      void queryClient.invalidateQueries({ queryKey: queryKeys.profile(updated.id) });
      Alert.alert('Profile Updated', 'Your profile details have been saved.', [
        { text: 'OK', onPress: () => router.back() },
      ]);
    } catch (err: any) {
      Alert.alert('Update Failed', err?.message || 'Unable to update profile.');
    } finally {
      setIsSaving(false);
    }
  };

  const uploadAvatarAsset = async (asset: ImagePicker.ImagePickerAsset) => {
    setIsUploadingPhoto(true);
    try {
      const mimeType = asset.mimeType || 'image/jpeg';
      const ext = mimeType.split('/')[1] || 'jpg';
      const form = new FormData();
      form.append('image', {
        uri: asset.uri,
        name: asset.fileName || `avatar-${Date.now()}.${ext}`,
        type: mimeType,
      } as any);

      const updated = await apiClient.post<AuthUser>('/users/me/avatar', form);
      setUser(updated);
      Alert.alert('Photo Updated', 'Your profile photo has been updated.');
    } catch (err: any) {
      Alert.alert('Upload Failed', err?.message || 'Unable to upload profile photo.');
    } finally {
      setIsUploadingPhoto(false);
    }
  };

  const handleChangePhoto = () => {
    appActionSheet.show({
      title: 'Change Profile Photo',
      subtitle: 'Choose an image source',
      options: [
        {
          id: 'camera',
          label: 'Take Photo',
          icon: 'camera-outline',
          onPress: async () => {
            const perm = await ImagePicker.requestCameraPermissionsAsync();
            if (!perm.granted) {
              appDialog.warning('Permission Needed', 'Please allow camera access to update your avatar.');
              return;
            }
            const result = await ImagePicker.launchCameraAsync({
              mediaTypes: ['images'],
              allowsEditing: true,
              aspect: [1, 1],
              quality: 0.85,
            });
            if (!result.canceled && result.assets?.[0]) {
              await uploadAvatarAsset(result.assets[0]);
            }
          },
        },
        {
          id: 'library',
          label: 'Choose from Library',
          icon: 'images-outline',
          onPress: async () => {
            const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
            if (!perm.granted) {
              appDialog.warning('Permission Needed', 'Please allow photo library access to update your avatar.');
              return;
            }
            const result = await ImagePicker.launchImageLibraryAsync({
              mediaTypes: ['images'],
              allowsEditing: true,
              aspect: [1, 1],
              quality: 0.85,
            });
            if (!result.canceled && result.assets?.[0]) {
              await uploadAvatarAsset(result.assets[0]);
            }
          },
        },
      ],
    });
  };

  return (
    <View style={styles.container}>
      <StatusBar style="dark" />
      <SafeAreaView edges={['top']} style={styles.safeArea}>
        {/* Header */}
        <View style={styles.header}>
          <TouchableOpacity
            onPress={handleBack}
            style={styles.backButton}
            hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
            accessibilityRole="button"
            accessibilityLabel="Go back"
          >
            <Ionicons name="arrow-back" size={24} color={Colors.text} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Profile Details</Text>
          <TouchableOpacity
            onPress={handleSave}
            disabled={isSaving}
            style={styles.saveHeaderButton}
            activeOpacity={0.7}
          >
            <Text style={styles.saveHeaderText}>Save</Text>
          </TouchableOpacity>
        </View>

        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.flexOne}
        >
          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.scrollContent}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="interactive"
            automaticallyAdjustKeyboardInsets
          >
          {/* Avatar Section */}
          <View style={styles.avatarSection}>
            <View style={styles.avatarWrapper}>
              <Image source={avatarSource} style={styles.avatar} resizeMode="cover" />
              <TouchableOpacity
                style={styles.cameraBadge}
                onPress={handleChangePhoto}
                disabled={isUploadingPhoto}
                activeOpacity={0.8}
              >
                {isUploadingPhoto ? (
                  <ActivityIndicator size="small" color={Colors.textLight} />
                ) : (
                  <Ionicons name="camera" size={16} color={Colors.textLight} />
                )}
              </TouchableOpacity>
            </View>
            <TouchableOpacity
              onPress={handleChangePhoto}
              disabled={isUploadingPhoto}
              style={styles.changePhotoBtn}
            >
              <Text style={styles.changePhotoText}>
                {isUploadingPhoto ? 'Uploading Photo...' : 'Change Profile Photo'}
              </Text>
            </TouchableOpacity>
          </View>

          {/* Highlights / Badges Row */}
          <View style={styles.statsCard}>
            <View style={styles.statBox}>
              <Text style={styles.statVal}>{swapsCount}</Text>
              <Text style={styles.statLbl}>Swaps</Text>
            </View>
            <View style={styles.statDivider} />
            <View style={styles.statBox}>
              <Text style={styles.statVal}>{listingsCount}</Text>
              <Text style={styles.statLbl}>Listings</Text>
            </View>
            <View style={styles.statDivider} />
            <View style={styles.statBox}>
              <View style={styles.ratingRow}>
                <Ionicons name="star" size={13} color="#C4975A" />
                <Text style={styles.statVal}> {ratingLabel}</Text>
              </View>
              <Text style={styles.statLbl}>Rating</Text>
            </View>
          </View>

          {/* Form Fields */}
          <View style={styles.section}>
            <Text style={styles.sectionHeader}>Basic Information</Text>
            <View style={styles.formCard}>
              <View style={styles.fieldGroup}>
                <Text style={styles.fieldLabel}>Full Name</Text>
                <TextInput
                  style={styles.input}
                  value={name}
                  onChangeText={setName}
                  placeholder="Full Name"
                  placeholderTextColor={Colors.textMuted}
                />
              </View>

              <View style={styles.fieldGroup}>
                <Text style={styles.fieldLabel}>Username</Text>
                <TextInput
                  style={[styles.input, styles.disabledInput]}
                  value={username}
                  editable={false}
                  placeholder="@username"
                  placeholderTextColor={Colors.textMuted}
                  autoCapitalize="none"
                />
              </View>

              <View style={[styles.fieldGroup, { marginBottom: 0 }]}>
                <Text style={styles.fieldLabel}>Bio</Text>
                <TextInput
                  style={[styles.input, styles.bioInput]}
                  value={bio}
                  onChangeText={setBio}
                  placeholder="Tell others about your style..."
                  placeholderTextColor={Colors.textMuted}
                  multiline
                  numberOfLines={3}
                />
              </View>
            </View>
          </View>

          {/* Contact Details */}
          <View style={styles.section}>
            <Text style={styles.sectionHeader}>Contact & Location</Text>
            <View style={styles.formCard}>
              <View style={styles.fieldGroup}>
                <Text style={styles.fieldLabel}>Email</Text>
                <TextInput
                  style={[styles.input, styles.disabledInput]}
                  value={authUser?.email || ''}
                  editable={false}
                  keyboardType="email-address"
                  autoCapitalize="none"
                />
              </View>

              <View style={styles.fieldGroup}>
                <Text style={styles.fieldLabel}>Phone</Text>
                <TextInput
                  style={styles.input}
                  value={phone}
                  onChangeText={setPhone}
                  keyboardType="phone-pad"
                />
              </View>

              <View style={[styles.fieldGroup, { marginBottom: 0 }]}>
                <Text style={styles.fieldLabel}>City / Area</Text>
                <TextInput
                  style={styles.input}
                  value={location}
                  onChangeText={setLocation}
                />
              </View>
            </View>
          </View>

          {/* Wardrobe Sizing Preferences */}
          <View style={styles.section}>
            <Text style={styles.sectionHeader}>Wardrobe Sizing Preferences</Text>
            <TouchableOpacity
              style={styles.sizeBox}
              onPress={() => router.push('/recommendation-settings')}
              activeOpacity={0.8}
            >
              <View style={styles.sizeLeft}>
                <View style={styles.sizeIconBadge}>
                  <Ionicons name="resize-outline" size={18} color={Colors.primary} />
                </View>
                <View>
                  <Text style={styles.sizeLabel}>Preferred Sizes</Text>
                  <Text style={styles.sizeValue}>
                    {preferredSizes.length > 0 ? preferredSizes.join(', ') : 'Not Set'}
                  </Text>
                </View>
              </View>
              <Ionicons name="chevron-forward" size={17} color={Colors.textMuted} />
            </TouchableOpacity>
          </View>

          {/* Action Button */}
          <TouchableOpacity
            style={styles.saveButton}
            onPress={handleSave}
            disabled={isSaving}
            activeOpacity={0.8}
          >
            <Text style={styles.saveButtonText}>
              {isSaving ? 'Saving Changes...' : 'Save Profile Changes'}
            </Text>
          </TouchableOpacity>
        </ScrollView>
        </KeyboardAvoidingView>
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
  flexOne: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.sm,
    paddingBottom: Spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Colors.borderLight,
  },
  backButton: {
    padding: Spacing.xs,
  },
  headerTitle: {
    fontFamily: Typography.fontFamily.brand,
    fontSize: Typography.fontSize.xl,
    fontWeight: Typography.fontWeight.bold,
    color: Colors.text,
  },
  saveHeaderButton: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
  },
  saveHeaderText: {
    fontFamily: Typography.fontFamily.sans,
    fontSize: Typography.fontSize.base,
    fontWeight: Typography.fontWeight.bold,
    color: Colors.primary,
  },
  scrollContent: {
    paddingBottom: 110,
  },
  avatarSection: {
    alignItems: 'center',
    paddingVertical: Spacing.xl,
  },
  avatarWrapper: {
    width: 90,
    height: 90,
    borderRadius: 45,
    backgroundColor: Colors.cardSubtle,
    borderWidth: 2,
    borderColor: Colors.borderLight,
    position: 'relative',
    overflow: 'visible',
  },
  avatar: {
    width: '100%',
    height: '100%',
    borderRadius: 45,
  },
  cameraBadge: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: Colors.background,
  },
  changePhotoBtn: {
    marginTop: Spacing.md,
  },
  changePhotoText: {
    fontFamily: Typography.fontFamily.sans,
    fontSize: Typography.fontSize.sm + 1,
    fontWeight: Typography.fontWeight.semiBold,
    color: Colors.primary,
  },
  statsCard: {
    flexDirection: 'row',
    backgroundColor: Colors.card,
    marginHorizontal: Spacing.xl,
    borderRadius: Radius.xl,
    paddingVertical: Spacing.md + 2,
    borderWidth: 1,
    borderColor: Colors.borderLight,
    marginBottom: Spacing.xl,
    alignItems: 'center',
    justifyContent: 'space-around',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.03,
    shadowRadius: 6,
    elevation: 1,
  },
  statBox: {
    alignItems: 'center',
    flex: 1,
  },
  statVal: {
    fontFamily: Typography.fontFamily.sans,
    fontSize: Typography.fontSize.base,
    fontWeight: Typography.fontWeight.bold,
    color: Colors.text,
  },
  statLbl: {
    fontFamily: Typography.fontFamily.sans,
    fontSize: Typography.fontSize.xs,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  ratingRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  statDivider: {
    width: StyleSheet.hairlineWidth,
    height: 24,
    backgroundColor: Colors.border,
  },
  section: {
    paddingHorizontal: Spacing.xl,
    marginBottom: Spacing.lg,
  },
  sectionHeader: {
    fontFamily: Typography.fontFamily.sans,
    fontSize: Typography.fontSize.xs,
    fontWeight: Typography.fontWeight.bold,
    color: Colors.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.8,
    marginBottom: Spacing.sm,
    marginLeft: 4,
  },
  formCard: {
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
  fieldGroup: {
    marginBottom: Spacing.md,
  },
  fieldLabel: {
    fontFamily: Typography.fontFamily.sans,
    fontSize: Typography.fontSize.xs,
    color: Colors.textSecondary,
    marginBottom: 6,
    fontWeight: Typography.fontWeight.semiBold,
  },
  input: {
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.borderLight,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm + 2,
    fontSize: Typography.fontSize.base,
    color: Colors.text,
  },
  disabledInput: {
    color: Colors.textMuted,
    backgroundColor: Colors.cardSubtle,
  },
  bioInput: {
    minHeight: 72,
    textAlignVertical: 'top',
    paddingTop: Spacing.sm + 2,
  },
  sizeBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: Colors.card,
    borderWidth: 1,
    borderColor: Colors.borderLight,
    borderRadius: Radius.xl,
    padding: Spacing.lg,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.03,
    shadowRadius: 6,
    elevation: 1,
  },
  sizeLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  sizeIconBadge: {
    width: 36,
    height: 36,
    borderRadius: 11,
    backgroundColor: Colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sizeLabel: {
    fontSize: Typography.fontSize.xs,
    color: Colors.textSecondary,
    marginBottom: 2,
  },
  sizeValue: {
    fontSize: Typography.fontSize.sm + 1,
    fontWeight: Typography.fontWeight.bold,
    color: Colors.primary,
  },
  saveButton: {
    backgroundColor: Colors.primary,
    marginHorizontal: Spacing.xl,
    paddingVertical: Spacing.md + 2,
    borderRadius: Radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: Spacing.sm,
    shadowColor: Colors.primary,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 2,
  },
  saveButtonText: {
    fontFamily: Typography.fontFamily.sans,
    fontSize: Typography.fontSize.base,
    fontWeight: Typography.fontWeight.bold,
    color: Colors.textLight,
  },
});
