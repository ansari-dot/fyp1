import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { ExpandableText } from '@/components/ExpandableText';
import { Colors } from '@/theme/colors';
import { Typography } from '@/theme/typography';
import { Spacing } from '@/theme/spacing';

interface ItemDescriptionSectionProps {
  description: string;
}

export const ItemDescriptionSection: React.FC<ItemDescriptionSectionProps> = ({
  description,
}) => {
  const trimmed = typeof description === 'string' ? description.trim() : '';
  if (!trimmed) return null;

  return (
    <View style={styles.container}>
      <Text style={styles.heading}>Description</Text>
      <ExpandableText
        text={trimmed}
        previewLines={4}
        collapseThresholdChars={180}
        style={styles.body}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    marginTop: Spacing.xl,
  },
  heading: {
    fontFamily: Typography.fontFamily.sans,
    fontSize: Typography.fontSize.base,
    fontWeight: Typography.fontWeight.bold,
    color: Colors.text,
    marginBottom: 6,
  },
  body: {
    fontFamily: Typography.fontFamily.sans,
    fontSize: Typography.fontSize.sm,
    lineHeight: 22,
    color: '#4A453E',
  },
});
