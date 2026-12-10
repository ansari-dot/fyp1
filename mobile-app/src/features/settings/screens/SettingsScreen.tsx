import React, { useMemo } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { useAuthStore } from '@/features/auth/store/auth.store';
import { useLocationStore } from '@/services/location/locationStore';
import { SettingsHeader } from '../components/SettingsHeader';
import { SettingsProfileCard } from '../components/SettingsProfileCard';
import { SettingsMenuItem } from '../components/SettingsMenuItem';
import { LogoutConfirmationModal } from '../components/LogoutConfirmationModal';
import { useSettings } from '../hooks/useSettings';
import { SettingsMenuItemConfig } from '../types/settings.types';
import { Colors } from '@/theme/colors';
import { Radius } from '@/theme/radius';
import { Spacing } from '@/theme/spacing';
import { Typography } from '@/theme/typography';

interface SettingsSection {
  title: string;
  items: SettingsMenuItemConfig[];
}

export const SettingsScreen: React.FC = () => {
  const {
    user,
    menuItems,
    isLogoutModalVisible,
    isLoggingOut,
    handleBackPress,
    handleProfilePress,
    handleMenuItemPress,
    confirmLogout,
    cancelLogout,
  } = useSettings();

  const authUser = useAuthStore((s) => s.user);
  const locationName = useLocationStore((s) => s.locationName);
  const locationSource = useLocationStore((s) => s.locationSource);
  const radiusKm = useLocationStore((s) => s.radiusKm);

  const enrichedItems = useMemo(() => {
    const catCount = authUser?.preferences?.preferredCategories?.length || 0;
    const styleCount = authUser?.preferences?.preferredStyles?.length || 0;
    const totalInterests = catCount + styleCount;

    return menuItems.map((item) => {
      if (item.id === 'location-radius') {
        return {
          ...item,
          subtitle: locationName
            ? `${locationName} • ${locationSource === 'gps' ? 'GPS' : 'Manual'}`
            : 'Tap to set your swap area',
          badgeText: `${radiusKm} km`,
        };
      }
      if (item.id === 'recommendation-prefs') {
        return {
          ...item,
          subtitle:
            totalInterests > 0
              ? `${totalInterests} selected interests & styles`
              : 'Personalize your Recommended feed',
          badgeText: totalInterests > 0 ? `${totalInterests} active` : undefined,
        };
      }
      if (item.id === 'edit-profile') {
        return { ...item, subtitle: 'Name, bio, photo & contact info' };
      }
      if (item.id === 'privacy-security') {
        return { ...item, subtitle: 'Visibility, distance & blocked users' };
      }
      return item;
    });
  }, [authUser?.preferences, locationName, locationSource, menuItems, radiusKm]);

  const sections = useMemo<SettingsSection[]>(() => {
    const byId = new Map(enrichedItems.map((i) => [i.id, i]));
    const pick = (ids: string[]) =>
      ids.map((id) => byId.get(id)).filter((x): x is SettingsMenuItemConfig => Boolean(x));

    return [
      {
        title: 'Discovery & Feed',
        items: pick(['location-radius', 'recommendation-prefs']),
      },
      {
        title: 'Wardrobe & Activity',
        items: pick(['my-listings', 'my-swaps', 'saved-items', 'disputes']),
      },
      {
        title: 'Account & Privacy',
        items: pick(['edit-profile', 'notifications', 'privacy-security']),
      },
      {
        title: 'Support',
        items: pick(['help-support', 'logout']),
      },
    ].filter((s) => s.items.length > 0);
  }, [enrichedItems]);

  return (
    <View style={styles.container}>
      <StatusBar style="dark" />
      <SafeAreaView edges={['top']} style={styles.safeArea}>
        <SettingsHeader onBack={handleBackPress} title="Settings" />

        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.scrollContent}
        >
          <SettingsProfileCard user={user} onPress={handleProfilePress} />

          {sections.map((section) => (
            <View key={section.title} style={styles.section}>
              <Text style={styles.sectionTitle}>{section.title}</Text>
              <View style={styles.sectionCard}>
                {section.items.map((item, index) => (
                  <SettingsMenuItem
                    key={item.id}
                    item={item}
                    onPress={handleMenuItemPress}
                    isLast={index === section.items.length - 1}
                  />
                ))}
              </View>
            </View>
          ))}
        </ScrollView>

        <LogoutConfirmationModal
          visible={isLogoutModalVisible}
          onCancel={cancelLogout}
          onConfirm={confirmLogout}
          isLoading={isLoggingOut}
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
  scrollContent: {
    paddingBottom: 110,
  },
  section: {
    marginBottom: Spacing.lg,
  },
  sectionTitle: {
    fontFamily: Typography.fontFamily.sans,
    fontSize: Typography.fontSize.xs,
    fontWeight: Typography.fontWeight.bold,
    color: Colors.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.8,
    paddingHorizontal: Spacing.xl + 4,
    marginBottom: Spacing.sm,
  },
  sectionCard: {
    marginHorizontal: Spacing.xl,
    backgroundColor: Colors.card,
    borderRadius: Radius.xl,
    borderWidth: 1,
    borderColor: Colors.borderLight,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.03,
    shadowRadius: 6,
    elevation: 1,
  },
});
