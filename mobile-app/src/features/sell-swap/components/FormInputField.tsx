import React from 'react';
import {
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Colors } from '@/theme/colors';
import { Typography } from '@/theme/typography';
import { Radius } from '@/theme/radius';

interface FormInputFieldProps {
  label: string;
  value: string;
  onChangeText: (text: string) => void;
  placeholder: string;
  multiline?: boolean;
  maxLength?: number;
  optional?: boolean;
}

export const FormInputField: React.FC<FormInputFieldProps> = ({
  label,
  value,
  onChangeText,
  placeholder,
  multiline = false,
  maxLength,
  optional = false,
}) => {
  return (
    <View style={styles.container}>
      <Text style={styles.label}>
        {label}
        {optional && <Text style={styles.optionalText}> (Optional)</Text>}
      </Text>
      <View style={[styles.inputBox, multiline && styles.multilineInputBox]}>
        <TextInput
          style={[styles.input, multiline && styles.multilineInput]}
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor="#9C988F"
          multiline={multiline}
          maxLength={maxLength}
          scrollEnabled={multiline}
          textAlignVertical={multiline ? 'top' : 'center'}
        />
      </View>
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
  inputBox: {
    height: 52,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: '#E8E3D9',
    backgroundColor: '#FAF8F5',
    paddingHorizontal: 16,
    justifyContent: 'center',
  },
  multilineInputBox: {
    height: 'auto',
    minHeight: 112,
    maxHeight: 220,
    paddingVertical: 12,
    justifyContent: 'flex-start',
  },
  input: {
    fontFamily: Typography.fontFamily.sans,
    fontSize: 14,
    color: Colors.text,
    padding: 0,
  },
  multilineInput: {
    minHeight: 88,
    maxHeight: 196,
    lineHeight: 20,
  },
});
