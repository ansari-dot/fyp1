import React from 'react';
import { Image, ImageSourcePropType, StyleSheet, Text, View } from 'react-native';
import { ExpandableText } from '@/components/ExpandableText';
import { StarRating } from '@/components/StarRating';
import { Colors } from '@/theme/colors';
import { Radius } from '@/theme/radius';
import { Spacing } from '@/theme/spacing';
import { Typography } from '@/theme/typography';

export interface ReviewCardItem {
  id: string;
  reviewerName: string;
  reviewerAvatar: ImageSourcePropType;
  rating: number;
  comment: string;
  createdAt: string;
}

interface ReviewCardProps {
  review: ReviewCardItem;
}

export const ReviewCard: React.FC<ReviewCardProps> = ({ review }) => {
  return (
    <View style={styles.card}>
      <View style={styles.topRow}>
        <Image source={review.reviewerAvatar} style={styles.avatar} />
        <View style={styles.metaCol}>
          <Text style={styles.name} numberOfLines={1}>
            {review.reviewerName}
          </Text>
          {!!review.createdAt && <Text style={styles.date}>{review.createdAt}</Text>}
        </View>
        <View style={styles.ratingCol}>
          <StarRating value={review.rating} readOnly size={13} />
        </View>
      </View>

      {!!review.comment && (
        <View style={styles.commentWrap}>
          <ExpandableText
            text={review.comment}
            previewLines={3}
            collapseThresholdChars={140}
            style={styles.comment}
          />
        </View>
      )}
    </View>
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
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.03,
    shadowRadius: 6,
    elevation: 1,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm + 2,
  },
  avatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: Colors.cardSubtle,
  },
  metaCol: {
    flex: 1,
    minWidth: 0,
  },
  name: {
    fontFamily: Typography.fontFamily.sans,
    fontSize: Typography.fontSize.sm + 1,
    fontWeight: Typography.fontWeight.bold,
    color: Colors.text,
  },
  date: {
    fontSize: Typography.fontSize.xs,
    color: Colors.textMuted,
    marginTop: 1,
  },
  ratingCol: {
    backgroundColor: Colors.accentLight,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 4,
    borderRadius: Radius.full,
  },
  commentWrap: {
    marginTop: Spacing.md,
    paddingTop: Spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: Colors.borderLight,
  },
  comment: {
    fontSize: Typography.fontSize.sm,
    color: Colors.textSecondary,
    lineHeight: 20,
  },
});
