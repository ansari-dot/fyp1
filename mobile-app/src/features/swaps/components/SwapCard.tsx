import React from 'react';
import {
  Image,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { ExpandableText } from '@/components/ExpandableText';
import { SwapItem } from '../types/swaps.types';
import { Colors } from '@/theme/colors';
import { Typography } from '@/theme/typography';
import { Radius } from '@/theme/radius';
import { Spacing } from '@/theme/spacing';

interface SwapCardProps {
  swap: SwapItem;
  onPress: (swap: SwapItem) => void;
  onPressPartner?: (swap: SwapItem) => void;
  onAccept?: (swap: SwapItem) => void;
  onReject?: (swap: SwapItem) => void;
  onComplete?: (swap: SwapItem) => void;
  onChat?: (swap: SwapItem) => void;
  onReview?: (swap: SwapItem) => void;
}

export const SwapCard: React.FC<SwapCardProps> = ({
  swap,
  onPress,
  onPressPartner,
  onAccept,
  onReject,
  onComplete,
  onChat,
  onReview,
}) => {
  const getStatusBadge = () => {
    switch (swap.status) {
      case 'pending':
        return { label: 'Pending Request', bg: '#FDF6E9', text: '#B88232' };
      case 'accepted':
        return { label: 'Accepted Trade', bg: '#E8EFE9', text: Colors.primary };
      case 'rejected':
        return { label: 'Declined', bg: '#FEE2E2', text: '#B91C1C' };
      case 'cancelled':
        return { label: 'Cancelled', bg: '#F4F1EA', text: Colors.textMuted };
      case 'completed':
      default:
        return { label: 'Completed Swap', bg: '#F4F1EA', text: Colors.textMuted };
    }
  };

  const badge = getStatusBadge();

  const [completing, setCompleting] = React.useState(false);

  const handleCompletePress = async () => {
    if (completing || !onComplete) return;
    setCompleting(true);
    try {
      await onComplete(swap);
    } finally {
      setCompleting(false);
    }
  };

  return (
    <TouchableOpacity
      style={styles.card}
      onPress={() => onPress(swap)}
      activeOpacity={0.85}
      accessibilityRole="button"
    >
      {/* Top Header: Partner details & status */}
      <View style={styles.cardHeader}>
        <TouchableOpacity
          style={styles.partnerInfo}
          onPress={() => onPressPartner?.(swap)}
          disabled={!onPressPartner || !swap.counterpartyId}
          activeOpacity={0.75}
        >
          <Image source={swap.senderAvatar} style={styles.avatar} resizeMode="cover" />
          <View>
            <Text style={styles.partnerName}>{swap.senderName}</Text>
            <Text style={styles.timeText}>{swap.createdAt}</Text>
          </View>
        </TouchableOpacity>

        <View style={[styles.badge, { backgroundColor: badge.bg }]}>
          <Text style={[styles.badgeText, { color: badge.text }]}>{badge.label}</Text>
        </View>
      </View>

      {/* Trade Items Row */}
      <View style={styles.itemsRow}>
        {/* Your Item */}
        <View style={styles.itemBox}>
          <Text style={styles.boxLabel}>You Give</Text>
          <Image source={swap.myItem.image} style={styles.itemImage} resizeMode="cover" />
          <Text style={styles.itemTitle} numberOfLines={2}>{swap.myItem.title}</Text>
          <Text style={styles.itemMeta}>{swap.myItem.size}</Text>
        </View>

        {/* Swap Exchange Icon */}
        <View style={styles.swapIconCircle}>
          <Ionicons name="repeat" size={18} color={Colors.primary} />
        </View>

        {/* Their Item */}
        <View style={styles.itemBox}>
          <Text style={styles.boxLabel}>You Get</Text>
          <Image source={swap.theirItem.image} style={styles.itemImage} resizeMode="cover" />
          <Text style={styles.itemTitle} numberOfLines={2}>{swap.theirItem.title}</Text>
          <Text style={styles.itemMeta}>{swap.theirItem.size}</Text>
        </View>
      </View>

      {/* Request message with expand/collapse */}
      {!!swap.message && (
        <View style={styles.messageBox}>
          <Text style={styles.messageLabel}>Request Note</Text>
          <ExpandableText
            text={swap.message}
            previewLines={3}
            collapseThresholdChars={100}
            style={styles.messageText}
          />
        </View>
      )}

      {/* Interactive Actions for pending / accepted */}
      {swap.status === 'pending' && swap.isIncoming && (
        <View style={styles.actionsRow}>
          <TouchableOpacity
            style={styles.declineButton}
            onPress={() => onReject?.(swap)}
            activeOpacity={0.7}
          >
            <Text style={styles.declineText}>Decline</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.acceptButton}
            onPress={() => onAccept?.(swap)}
            activeOpacity={0.8}
          >
            <Text style={styles.acceptText}>Accept Swap</Text>
          </TouchableOpacity>
        </View>
      )}

      {swap.status === 'accepted' && (
        <View style={styles.actionsRow}>
          {onChat ? (
            <TouchableOpacity
              style={[styles.completeButton, { flex: 1, backgroundColor: Colors.surface, borderWidth: 1, borderColor: Colors.primary }]}
              onPress={() => onChat(swap)}
              activeOpacity={0.8}
            >
              <Ionicons name="chatbubble-outline" size={16} color={Colors.primary} />
              <Text style={[styles.completeText, { color: Colors.primary }]}>Open in Chat</Text>
            </TouchableOpacity>
          ) : (
            <TouchableOpacity
              style={[styles.completeButton, { flex: 1, backgroundColor: Colors.surface, borderWidth: 1, borderColor: Colors.primary }]}
              onPress={() => onPress(swap)}
              activeOpacity={0.8}
            >
              <Ionicons name="chatbubbles-outline" size={16} color={Colors.primary} />
              <Text style={[styles.completeText, { color: Colors.primary }]}>Chat &amp; Options</Text>
            </TouchableOpacity>
          )}
          <TouchableOpacity
            style={[
              styles.completeButton,
              { flex: 1 },
              (completing || swap.isConfirmedByMe) && { opacity: 0.6 },
            ]}
            onPress={handleCompletePress}
            disabled={completing || Boolean(swap.isConfirmedByMe)}
            activeOpacity={0.8}
          >
            <Ionicons name="checkmark-done" size={16} color={Colors.textLight} />
            <Text style={styles.completeText}>
              {swap.isConfirmedByMe ? 'Waiting for Partner' : completing ? 'Completed' : 'Confirm Complete'}
            </Text>
          </TouchableOpacity>
        </View>
      )}

      {swap.status === 'completed' && !swap.hasReviewed && swap.counterpartyId && onReview && (
        <View style={styles.actionsRow}>
          <View style={[styles.completeButton, { flex: 1, opacity: 0.55 }]}>
            <Ionicons name="checkmark-done" size={16} color={Colors.textLight} />
            <Text style={styles.completeText}>Completed</Text>
          </View>
          <TouchableOpacity
            style={[styles.reviewButton, { flex: 1 }]}
            onPress={() => onReview(swap)}
            activeOpacity={0.8}
          >
            <Ionicons name="star-outline" size={16} color={Colors.textLight} />
            <Text style={styles.reviewButtonText}>Leave a Review</Text>
          </TouchableOpacity>
        </View>
      )}

      {swap.status === 'completed' && swap.hasReviewed && (
        <View style={styles.reviewedPill}>
          <Ionicons name="checkmark-circle" size={14} color={Colors.primary} />
          <Text style={styles.reviewedPillText}>Reviewed</Text>
        </View>
      )}
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  card: {
    backgroundColor: Colors.card,
    borderRadius: Radius.xl,
    padding: Spacing.lg,
    marginHorizontal: Spacing.xl,
    marginBottom: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.borderLight,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 1,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: Spacing.md,
  },
  partnerInfo: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  avatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    marginRight: Spacing.sm,
    backgroundColor: Colors.cardSubtle,
  },
  partnerName: {
    fontFamily: Typography.fontFamily.sans,
    fontSize: Typography.fontSize.sm + 1,
    fontWeight: Typography.fontWeight.bold,
    color: Colors.text,
  },
  timeText: {
    fontFamily: Typography.fontFamily.sans,
    fontSize: Typography.fontSize.xs,
    color: Colors.textMuted,
  },
  badge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radius.full,
  },
  badgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  itemsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: Colors.cardSubtle,
    borderRadius: Radius.lg,
    padding: Spacing.md,
  },
  itemBox: {
    flex: 1,
    alignItems: 'center',
  },
  boxLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: Colors.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 4,
  },
  itemImage: {
    width: 68,
    height: 68,
    borderRadius: Radius.md,
    backgroundColor: Colors.card,
    marginBottom: 4,
  },
  itemTitle: {
    fontFamily: Typography.fontFamily.sans,
    fontSize: Typography.fontSize.xs + 1,
    fontWeight: Typography.fontWeight.semiBold,
    color: Colors.text,
  },
  itemMeta: {
    fontSize: 10,
    color: Colors.textMuted,
  },
  swapIconCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: Colors.card,
    alignItems: 'center',
    justifyContent: 'center',
    marginHorizontal: Spacing.sm,
    borderWidth: 1,
    borderColor: Colors.borderLight,
  },
  messageBox: {
    marginTop: Spacing.md,
    padding: Spacing.md,
    borderRadius: Radius.md,
    backgroundColor: Colors.background,
    borderLeftWidth: 3,
    borderLeftColor: Colors.primary,
  },
  messageLabel: {
    fontFamily: Typography.fontFamily.sans,
    fontSize: 10,
    fontWeight: Typography.fontWeight.bold,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    color: Colors.textMuted,
    marginBottom: 4,
  },
  messageText: {
    fontFamily: Typography.fontFamily.sans,
    fontSize: Typography.fontSize.sm,
    lineHeight: 20,
    color: Colors.text,
  },
  actionsRow: {
    flexDirection: 'row',
    marginTop: Spacing.md,
    gap: Spacing.sm,
  },
  declineButton: {
    flex: 1,
    paddingVertical: Spacing.sm,
    borderRadius: Radius.full,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  declineText: {
    fontFamily: Typography.fontFamily.sans,
    fontSize: Typography.fontSize.sm,
    color: Colors.textSecondary,
    fontWeight: Typography.fontWeight.semiBold,
  },
  acceptButton: {
    flex: 2,
    backgroundColor: Colors.primary,
    paddingVertical: Spacing.sm,
    borderRadius: Radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  acceptText: {
    fontFamily: Typography.fontFamily.sans,
    fontSize: Typography.fontSize.sm,
    color: Colors.textLight,
    fontWeight: Typography.fontWeight.bold,
  },
  completeButton: {
    flex: 1,
    flexDirection: 'row',
    backgroundColor: Colors.primary,
    paddingVertical: Spacing.sm + 2,
    borderRadius: Radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  completeText: {
    fontFamily: Typography.fontFamily.sans,
    fontSize: Typography.fontSize.sm,
    color: Colors.textLight,
    fontWeight: Typography.fontWeight.bold,
  },
  reviewButton: {
    flex: 1,
    flexDirection: 'row',
    backgroundColor: Colors.accent,
    paddingVertical: Spacing.sm + 2,
    borderRadius: Radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  reviewButtonText: {
    fontFamily: Typography.fontFamily.sans,
    fontSize: Typography.fontSize.sm,
    color: Colors.textLight,
    fontWeight: Typography.fontWeight.bold,
  },
  reviewedPill: {
    marginTop: Spacing.md,
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: Colors.primaryLight,
    paddingHorizontal: Spacing.md,
    paddingVertical: 5,
    borderRadius: Radius.full,
  },
  reviewedPillText: {
    fontSize: Typography.fontSize.xs,
    fontWeight: Typography.fontWeight.bold,
    color: Colors.primary,
  },
});
