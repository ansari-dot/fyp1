import React from 'react';
import {
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { PrivacySecurityHeader } from '../components/PrivacySecurityHeader';
import { ChangePasswordModal } from '../components/ChangePasswordModal';
import { DeleteAccountModal } from '../components/DeleteAccountModal';
import { usePrivacySecurity } from '../hooks/usePrivacySecurity';
import { Colors } from '@/theme/colors';
import { Radius } from '@/theme/radius';
import { Typography } from '@/theme/typography';
import { Spacing } from '@/theme/spacing';

export const PrivacySecurityScreen: React.FC = () => {
  const {
    settings,
    sessions,
    isPasswordModalVisible,
    setIsPasswordModalVisible,
    isDeleteModalVisible,
    setIsDeleteModalVisible,
    isLoading,
    handleBack,
    toggleSetting,
    handleChangePassword,
    handleDeleteAccount,
    handleInspectSessions,
  } = usePrivacySecurity();

  return (
    <View style={styles.container}>
      <StatusBar style="dark" />
      <SafeAreaView edges={['top']} style={styles.safeArea}>
        <PrivacySecurityHeader onBack={handleBack} />

        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.scrollContent}
        >
          {/* Section: Account Security */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Account Security</Text>
            <View style={styles.card}>
              <TouchableOpacity
                style={styles.row}
                onPress={() => setIsPasswordModalVisible(true)}
                activeOpacity={0.7}
              >
                <View style={styles.rowLeft}>
                  <View style={styles.iconBadge}>
                    <Ionicons name="key-outline" size={18} color={Colors.primary} />
                  </View>
                  <View style={styles.rowTextWrap}>
                    <Text style={styles.rowTitle}>Change Password</Text>
                    <Text style={styles.rowSubtitle}>Update account password securely</Text>
                  </View>
                </View>
                <Ionicons name="chevron-forward" size={17} color={Colors.textMuted} />
              </TouchableOpacity>

              <View style={styles.separator} />

              <View style={styles.row}>
                <View style={styles.rowLeft}>
                  <View style={[styles.iconBadge, { backgroundColor: Colors.cardSubtle }]}>
                    <Ionicons name="shield-checkmark-outline" size={18} color={Colors.textSecondary} />
                  </View>
                  <View style={styles.rowTextWrap}>
                    <Text style={styles.rowTitle}>Two-Factor Authentication</Text>
                    <Text style={styles.rowSubtitle}>Unavailable until server-side 2FA is enabled</Text>
                  </View>
                </View>
                <View style={styles.unavailablePill}>
                  <Text style={styles.unavailableText}>Soon</Text>
                </View>
              </View>

              <View style={styles.separator} />

              <TouchableOpacity style={styles.row} onPress={handleInspectSessions} activeOpacity={0.7}>
                <View style={styles.rowLeft}>
                  <View style={styles.iconBadge}>
                    <Ionicons name="phone-portrait-outline" size={18} color={Colors.primary} />
                  </View>
                  <View style={styles.rowTextWrap}>
                    <Text style={styles.rowTitle}>Active Device Sessions</Text>
                    <Text style={styles.rowSubtitle}>
                      {sessions.length > 0
                        ? `${sessions.length} active session(s)`
                        : 'Manage signed-in devices'}
                    </Text>
                  </View>
                </View>
                <View style={styles.activePill}>
                  <Text style={styles.activeText}>Active</Text>
                </View>
              </TouchableOpacity>
            </View>
          </View>

          {/* Section: Privacy Preferences */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Privacy Preferences</Text>
            <View style={styles.card}>
              <View style={styles.row}>
                <View style={styles.rowLeft}>
                  <View style={styles.iconBadge}>
                    <Ionicons name="eye-outline" size={18} color={Colors.primary} />
                  </View>
                  <View style={styles.rowTextWrap}>
                    <Text style={styles.rowTitle}>Public Wardrobe Profile</Text>
                    <Text style={styles.rowSubtitle}>Allow members to view your listings</Text>
                  </View>
                </View>
                <Switch
                  value={settings.isProfilePublic}
                  onValueChange={() => toggleSetting('isProfilePublic')}
                  trackColor={{ false: Colors.border, true: Colors.primary }}
                />
              </View>

              <View style={styles.separator} />

              <View style={styles.row}>
                <View style={styles.rowLeft}>
                  <View style={styles.iconBadge}>
                    <Ionicons name="location-outline" size={18} color={Colors.primary} />
                  </View>
                  <View style={styles.rowTextWrap}>
                    <Text style={styles.rowTitle}>Show Proximity Distance</Text>
                    <Text style={styles.rowSubtitle}>Show approximate km to nearby swappers</Text>
                  </View>
                </View>
                <Switch
                  value={settings.showDistance}
                  onValueChange={() => toggleSetting('showDistance')}
                  trackColor={{ false: Colors.border, true: Colors.primary }}
                />
              </View>

              <View style={styles.separator} />

              <View style={styles.row}>
                <View style={styles.rowLeft}>
                  <View style={styles.iconBadge}>
                    <Ionicons name="checkmark-done-outline" size={18} color={Colors.primary} />
                  </View>
                  <View style={styles.rowTextWrap}>
                    <Text style={styles.rowTitle}>Read Receipts in Messages</Text>
                    <Text style={styles.rowSubtitle}>Show when trade messages are viewed</Text>
                  </View>
                </View>
                <Switch
                  value={settings.readReceipts}
                  onValueChange={() => toggleSetting('readReceipts')}
                  trackColor={{ false: Colors.border, true: Colors.primary }}
                />
              </View>
            </View>
          </View>

          {/* Section: Account Management */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Account Management</Text>
            <View style={styles.card}>
              <TouchableOpacity
                style={styles.row}
                onPress={() => setIsDeleteModalVisible(true)}
                activeOpacity={0.7}
              >
                <View style={styles.rowLeft}>
                  <View style={[styles.iconBadge, { backgroundColor: '#FEF2F2' }]}>
                    <Ionicons name="trash-outline" size={18} color={Colors.favorite} />
                  </View>
                  <View style={styles.rowTextWrap}>
                    <Text style={[styles.rowTitle, { color: Colors.favorite }]}>Delete Account</Text>
                    <Text style={styles.rowSubtitle}>Permanently remove your account and data</Text>
                  </View>
                </View>
                <Ionicons name="chevron-forward" size={17} color={Colors.textMuted} />
              </TouchableOpacity>
            </View>
          </View>
        </ScrollView>

        <ChangePasswordModal
          visible={isPasswordModalVisible}
          onClose={() => setIsPasswordModalVisible(false)}
          onSubmit={handleChangePassword}
          isLoading={isLoading}
        />

        <DeleteAccountModal
          visible={isDeleteModalVisible}
          onClose={() => setIsDeleteModalVisible(false)}
          onConfirm={handleDeleteAccount}
          isLoading={isLoading}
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
    paddingTop: Spacing.sm,
    paddingBottom: 110,
  },
  section: {
    marginBottom: Spacing.lg,
    paddingHorizontal: Spacing.xl,
  },
  sectionTitle: {
    fontFamily: Typography.fontFamily.sans,
    fontSize: Typography.fontSize.xs,
    fontWeight: Typography.fontWeight.bold,
    color: Colors.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.8,
    marginBottom: Spacing.sm,
    marginLeft: 4,
  },
  card: {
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
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md + 2,
  },
  rowLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    marginRight: Spacing.md,
  },
  iconBadge: {
    width: 36,
    height: 36,
    borderRadius: 11,
    backgroundColor: Colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: Spacing.md,
  },
  rowTextWrap: {
    flex: 1,
  },
  rowTitle: {
    fontFamily: Typography.fontFamily.sans,
    fontSize: Typography.fontSize.base,
    fontWeight: Typography.fontWeight.semiBold,
    color: Colors.text,
  },
  rowSubtitle: {
    fontFamily: Typography.fontFamily.sans,
    fontSize: Typography.fontSize.xs,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  separator: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: Colors.borderLight,
    marginLeft: Spacing.lg + 36 + Spacing.md,
    marginRight: Spacing.lg,
  },
  activePill: {
    backgroundColor: Colors.primaryLight,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  activeText: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.primary,
  },
  unavailablePill: {
    backgroundColor: Colors.cardSubtle,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.borderLight,
  },
  unavailableText: {
    fontSize: 11,
    fontWeight: '600',
    color: Colors.textMuted,
  },
});
