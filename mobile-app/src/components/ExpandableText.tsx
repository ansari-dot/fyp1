import React, { useState } from 'react';
import {
  GestureResponderEvent,
  StyleProp,
  StyleSheet,
  Text,
  TextStyle,
  TouchableOpacity,
  View,
  ViewStyle,
} from 'react-native';
import { Colors } from '@/theme/colors';
import { Typography } from '@/theme/typography';

interface ExpandableTextProps {
  text?: string | null;
  previewLines?: number;
  collapseThresholdChars?: number;
  style?: StyleProp<TextStyle>;
  containerStyle?: StyleProp<ViewStyle>;
  toggleStyle?: StyleProp<TextStyle>;
  moreLabel?: string;
  lessLabel?: string;
  selectable?: boolean;
}

export const ExpandableText: React.FC<ExpandableTextProps> = ({
  text,
  previewLines = 3,
  collapseThresholdChars = 110,
  style,
  containerStyle,
  toggleStyle,
  moreLabel = 'View More',
  lessLabel = 'Show Less',
  selectable = true,
}) => {
  const [expanded, setExpanded] = useState(false);
  const [measuredOverflow, setMeasuredOverflow] = useState(false);

  const normalized = typeof text === 'string' ? text.trim() : '';
  if (!normalized) return null;

  const lineCountHint = normalized.split(/\r?\n/).length;
  const shouldAllowExpand =
    measuredOverflow || normalized.length > collapseThresholdChars || lineCountHint > previewLines;

  const handleToggle = (e: GestureResponderEvent) => {
    e.stopPropagation();
    setExpanded((prev) => !prev);
  };

  return (
    <View style={[styles.container, containerStyle]}>
      <Text
        style={[styles.text, style]}
        numberOfLines={expanded ? undefined : previewLines}
        selectable={selectable}
        onTextLayout={(e) => {
          if (!expanded && e.nativeEvent.lines.length > previewLines) {
            setMeasuredOverflow(true);
          }
        }}
      >
        {normalized}
      </Text>

      {shouldAllowExpand && (
        <TouchableOpacity
          onPress={handleToggle}
          activeOpacity={0.7}
          hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
          style={styles.toggleBtn}
          accessibilityRole="button"
          accessibilityLabel={expanded ? lessLabel : moreLabel}
        >
          <Text style={[styles.toggleText, toggleStyle]}>
            {expanded ? lessLabel : moreLabel}
          </Text>
        </TouchableOpacity>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    width: '100%',
    flexShrink: 1,
  },
  text: {
    fontFamily: Typography.fontFamily.sans,
    fontSize: Typography.fontSize.sm,
    lineHeight: 21,
    color: Colors.text,
  },
  toggleBtn: {
    alignSelf: 'flex-start',
    marginTop: 4,
    paddingVertical: 2,
  },
  toggleText: {
    fontFamily: Typography.fontFamily.sans,
    fontSize: Typography.fontSize.xs + 1,
    fontWeight: Typography.fontWeight.bold,
    color: Colors.primary,
  },
});
