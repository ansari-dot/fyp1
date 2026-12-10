import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '@/theme/colors';
import { Typography } from '@/theme/typography';
import { Radius } from '@/theme/radius';

interface FormSelectFieldProps {
  label: string;
  value: string;
  placeholder: string;
  onPress: () => void;
  icon?: keyof typeof Ionicons.glyphMap;
  optional?: boolean;
}

export const FormSelectField: React.FC<FormSelectFieldProps> = ({
  label,
  value,
  placeholder,
  onPress,
  icon,
  optional = false,
}) => {
  const hasValue = Boolean(value);

  return (
    <View style={styles.container}>
      <Text style={styles.label}>
        {label}
        {optional && <Text style={styles.optionalText}> (Optional)</Text>}
      </Text>
      <TouchableOpacity
        onPress={onPress}
        style={styles.selectBox}
        activeOpacity={0.8}
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${value || placeholder}`}
      >
        <View style={styles.contentLeft}>
          {icon && (
            <Ionicons
              name={icon}
              size={16}
              color={Colors.primary}
              style={styles.leadingIcon}
            />
          )}
          <Text
            style={[styles.valueText, !hasValue && styles.placeholderText]}
            numberOfLines={1}
          >
            {hasValue ? value : placeholder}
          </Text>
        </View>
        <Ionicons name="chevron-down" size={18} color="#9C988F" />
      </TouchableOpacity>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    marginTop: 14,
  },
  label: {
    fontFamily: Typography.fontFamily.sans,
    fontSize: 14,
    fontWeight: '700',
    color: Colors.text,
    marginBottom: 6,
  },
  optionalText: {
    fontWeight: '400',
    color: Colors.textMuted,
  },
  selectBox: {
    height: 52,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: '#E8E3D9',
    backgroundColor: '#FAF8F5',
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  contentLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    marginRight: 8,
  },
  leadingIcon: {
    marginRight: 8,
  },
  valueText: {
    fontFamily: Typography.fontFamily.sans,
    fontSize: 14,
    fontWeight: '500',
    color: Colors.text,
  },
  placeholderText: {
    color: '#9C988F',
    fontWeight: '400',
  },
});
