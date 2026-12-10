import React from 'react';
import {
  Linking,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { appDialog } from '@/components/OverlayProvider';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { HelpSupportHeader } from '../components/HelpSupportHeader';
import { FAQAccordionItem } from '../components/FAQAccordionItem';
import { FAQ_ITEMS } from '../constants/help-support.constants';
import { Colors } from '@/theme/colors';
import { Typography } from '@/theme/typography';
import { Radius } from '@/theme/radius';
import { Spacing } from '@/theme/spacing';

export const HelpSupportScreen: React.FC = () => {
  const router = useRouter();

  const handleBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/settings');
    }
  };

  const handleEmailSupport = () => {
    Linking.openURL('mailto:support@rewearx.com?subject=ReWearX%20Support%20Request').catch(() => {
      appDialog.info('Email Support', 'Contact us at: support@rewearx.com');
    });
  };

  const handleReportProblem = () => {
    router.push('/disputes');
  };

  return (
    <View style={styles.container}>
      <StatusBar style="dark" />
      <SafeAreaView edges={['top']} style={styles.safeArea}>
        {/* Header */}
        <HelpSupportHeader onBack={handleBack} />

        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.scrollContent}
        >
          {/* Section 1: Contact Support Channels */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Get in Touch</Text>

            <View style={styles.channelsRow}>
              <TouchableOpacity
                style={styles.channelCard}
                onPress={handleEmailSupport}
                activeOpacity={0.8}
              >
                <View style={styles.channelIcon}>
                  <Ionicons name="mail-outline" size={22} color={Colors.primary} />
                </View>
                <Text style={styles.channelTitle}>Email Us</Text>
                <Text style={styles.channelSub}>support@rewearx.com</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.channelCard}
                onPress={handleReportProblem}
                activeOpacity={0.8}
              >
                <View style={styles.channelIcon}>
                  <Ionicons name="bug-outline" size={22} color={Colors.primary} />
                </View>
                <Text style={styles.channelTitle}>Report Issue</Text>
                <Text style={styles.channelSub}>App bugs & disputes</Text>
              </TouchableOpacity>
            </View>
          </View>

          {/* Section 2: FAQ Accordions */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Frequently Asked Questions</Text>
            {FAQ_ITEMS.map((item) => (
              <FAQAccordionItem key={item.id} item={item} />
            ))}
          </View>

          {/* Section 3: Legal & Resources */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>About & Legal</Text>
            <View style={styles.legalCard}>
              <TouchableOpacity
                style={styles.linkRow}
                onPress={() => appDialog.info('Terms of Service', 'ReWearX Circular Marketplace Terms & Conditions.')}
                activeOpacity={0.7}
              >
                <View style={styles.linkLeft}>
                  <View style={styles.linkIconBadge}>
                    <Ionicons name="document-text-outline" size={16} color={Colors.primary} />
                  </View>
                  <Text style={styles.linkText}>Terms of Service</Text>
                </View>
                <Ionicons name="chevron-forward" size={16} color={Colors.textMuted} />
              </TouchableOpacity>

              <View style={styles.separator} />

              <TouchableOpacity
                style={styles.linkRow}
                onPress={() => appDialog.info('Privacy Policy', 'ReWearX Data Protection & User Privacy Policy.')}
                activeOpacity={0.7}
              >
                <View style={styles.linkLeft}>
                  <View style={styles.linkIconBadge}>
                    <Ionicons name="shield-outline" size={16} color={Colors.primary} />
                  </View>
                  <Text style={styles.linkText}>Privacy Policy</Text>
                </View>
                <Ionicons name="chevron-forward" size={16} color={Colors.textMuted} />
              </TouchableOpacity>

              <View style={styles.separator} />

              <TouchableOpacity
                style={styles.linkRow}
                onPress={() => appDialog.info('About ReWearX', 'Version 1.0.0 • Circular fashion swap platform.')}
                activeOpacity={0.7}
              >
                <View style={styles.linkLeft}>
                  <View style={[styles.linkIconBadge, { backgroundColor: Colors.accentLight }]}>
                    <Ionicons name="information-circle-outline" size={16} color={Colors.accent} />
                  </View>
                  <Text style={styles.linkText}>About ReWearX</Text>
                </View>
                <Ionicons name="chevron-forward" size={16} color={Colors.textMuted} />
              </TouchableOpacity>
            </View>
          </View>
        </ScrollView>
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
    paddingVertical: Spacing.md,
    paddingBottom: 110, // Full clearance above global bottom tab bar
  },
  section: {
    marginBottom: Spacing.xl,
    paddingHorizontal: Spacing.xl,
  },
  sectionTitle: {
    fontFamily: Typography.fontFamily.sans,
    fontSize: Typography.fontSize.xs + 1,
    fontWeight: Typography.fontWeight.bold,
    color: Colors.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.8,
    marginBottom: Spacing.md,
  },
  channelsRow: {
    flexDirection: 'row',
    gap: Spacing.md,
  },
  channelCard: {
    flex: 1,
    backgroundColor: Colors.card,
    borderRadius: Radius.lg,
    padding: Spacing.md + 2,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.borderLight,
  },
  channelIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#E8EFE9',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.sm,
  },
  channelTitle: {
    fontFamily: Typography.fontFamily.sans,
    fontSize: Typography.fontSize.sm + 1,
    fontWeight: Typography.fontWeight.bold,
    color: Colors.text,
    marginBottom: 2,
  },
  channelSub: {
    fontFamily: Typography.fontFamily.sans,
    fontSize: Typography.fontSize.xs,
    color: Colors.textSecondary,
    textAlign: 'center',
  },
  legalCard: {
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
  linkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md + 2,
  },
  linkLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  linkIconBadge: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: Colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  linkText: {
    fontFamily: Typography.fontFamily.sans,
    fontSize: Typography.fontSize.sm + 1,
    color: Colors.text,
    fontWeight: Typography.fontWeight.semiBold,
  },
  separator: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: Colors.borderLight,
    marginLeft: Spacing.lg + 32 + Spacing.md,
    marginRight: Spacing.lg,
  },
});
