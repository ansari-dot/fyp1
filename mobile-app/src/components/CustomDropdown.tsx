import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  TouchableWithoutFeedback,
  useColorScheme,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '@/theme/colors';
import { Radius } from '@/theme/radius';
import { Spacing } from '@/theme/spacing';
import { Typography } from '@/theme/typography';

export interface DropdownOption<T = string> {
  label: string;
  value: T;
  subtitle?: string;
  icon?: keyof typeof Ionicons.glyphMap;
  disabled?: boolean;
}

export interface CustomDropdownProps<T = string> {
  label?: string;
  placeholder?: string;
  options: DropdownOption<T>[];
  value?: T | null;
  onSelect: (value: T, option: DropdownOption<T>) => void;
  searchable?: boolean;
  searchPlaceholder?: string;
  disabled?: boolean;
  loading?: boolean;
  error?: string | null;
  modalTitle?: string;
}

export function CustomDropdown<T = string>({
  label,
  placeholder = 'Select an option',
  options,
  value,
  onSelect,
  searchable = false,
  searchPlaceholder = 'Search options...',
  disabled = false,
  loading = false,
  error,
  modalTitle,
}: CustomDropdownProps<T>) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const insets = useSafeAreaInsets();
  const isDark = useColorScheme() === 'dark';

  const selectedOption = useMemo(
    () => options.find((opt) => opt.value === value) || null,
    [options, value]
  );

  const filteredOptions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      (opt) =>
        opt.label.toLowerCase().includes(q) ||
        (opt.subtitle && opt.subtitle.toLowerCase().includes(q))
    );
  }, [options, query]);

  const cardBg = isDark ? '#1C1B19' : Colors.card;
  const subtleBg = isDark ? '#262421' : Colors.cardSubtle;
  const textColor = isDark ? '#F5F3EE' : Colors.text;
  const mutedColor = isDark ? '#A8A29E' : Colors.textSecondary;
  const borderColor = isDark ? 'rgba(255,255,255,0.1)' : Colors.border;

  const handleClose = () => {
    setOpen(false);
    setQuery('');
  };

  return (
    <View style={styles.wrapper}>
      {label ? <Text style={[styles.label, { color: textColor }]}>{label}</Text> : null}

      <TouchableOpacity
        style={[
          styles.trigger,
          { backgroundColor: cardBg, borderColor: error ? '#DC2626' : borderColor },
          disabled && styles.triggerDisabled,
        ]}
        onPress={() => {
          if (!disabled && !loading) setOpen(true);
        }}
        disabled={disabled || loading}
        activeOpacity={0.78}
        accessibilityRole="button"
        accessibilityLabel={label || placeholder}
      >
        <View style={styles.triggerLeft}>
          {selectedOption?.icon ? (
            <Ionicons name={selectedOption.icon} size={18} color={Colors.primary} />
          ) : null}
          <Text
            style={[
              styles.triggerText,
              { color: selectedOption ? textColor : mutedColor },
            ]}
            numberOfLines={1}
          >
            {selectedOption ? selectedOption.label : placeholder}
          </Text>
        </View>
        {loading ? (
          <ActivityIndicator size="small" color={Colors.primary} />
        ) : (
          <Ionicons
            name={open ? 'chevron-up' : 'chevron-down'}
            size={18}
            color={mutedColor}
          />
        )}
      </TouchableOpacity>

      {error ? <Text style={styles.errorText}>{error}</Text> : null}

      <Modal
        visible={open}
        transparent
        animationType="slide"
        statusBarTranslucent
        onRequestClose={handleClose}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.flexOne}
        >
          <TouchableWithoutFeedback onPress={handleClose}>
            <View style={styles.backdrop}>
              <TouchableWithoutFeedback>
                <View
                  style={[
                    styles.sheet,
                    {
                      backgroundColor: cardBg,
                      paddingBottom: Math.max(insets.bottom, Spacing.lg),
                    },
                  ]}
                >
                  <View style={[styles.header, { borderBottomColor: borderColor }]}>
                    <Text style={[styles.sheetTitle, { color: textColor }]}>
                      {modalTitle || label || placeholder}
                    </Text>
                    <TouchableOpacity onPress={handleClose} style={styles.closeBtn}>
                      <Ionicons name="close" size={20} color={textColor} />
                    </TouchableOpacity>
                  </View>

                  {searchable && (
                    <View
                      style={[
                        styles.searchBox,
                        { backgroundColor: subtleBg, borderColor },
                      ]}
                    >
                      <Ionicons name="search-outline" size={17} color={mutedColor} />
                      <TextInput
                        style={[styles.searchInput, { color: textColor }]}
                        value={query}
                        onChangeText={setQuery}
                        placeholder={searchPlaceholder}
                        placeholderTextColor={mutedColor}
                      />
                      {query.length > 0 && (
                        <TouchableOpacity onPress={() => setQuery('')}>
                          <Ionicons name="close-circle" size={17} color={mutedColor} />
                        </TouchableOpacity>
                      )}
                    </View>
                  )}

                  <FlatList
                    data={filteredOptions}
                    keyExtractor={(item, idx) => `${String(item.value)}-${idx}`}
                    keyboardShouldPersistTaps="handled"
                    style={styles.list}
                    renderItem={({ item }) => {
                      const isSelected = item.value === value;
                      return (
                        <TouchableOpacity
                          style={[
                            styles.optionRow,
                            isSelected && { backgroundColor: subtleBg },
                            item.disabled && styles.optionDisabled,
                            { borderBottomColor: borderColor },
                          ]}
                          onPress={() => {
                            if (item.disabled) return;
                            onSelect(item.value, item);
                            handleClose();
                          }}
                          disabled={item.disabled}
                          activeOpacity={0.75}
                        >
                          <View style={styles.optionLeft}>
                            {item.icon ? (
                              <Ionicons
                                name={item.icon}
                                size={18}
                                color={isSelected ? Colors.primary : mutedColor}
                              />
                            ) : null}
                            <View style={styles.flexOne}>
                              <Text
                                style={[
                                  styles.optionLabel,
                                  { color: isSelected ? Colors.primary : textColor },
                                ]}
                              >
                                {item.label}
                              </Text>
                              {item.subtitle ? (
                                <Text style={[styles.optionSub, { color: mutedColor }]}>
                                  {item.subtitle}
                                </Text>
                              ) : null}
                            </View>
                          </View>
                          {isSelected ? (
                            <Ionicons name="checkmark-circle" size={18} color={Colors.primary} />
                          ) : null}
                        </TouchableOpacity>
                      );
                    }}
                    ListEmptyComponent={
                      <View style={styles.emptyWrap}>
                        <Text style={[styles.emptyText, { color: mutedColor }]}>
                          No matching options found.
                        </Text>
                      </View>
                    }
                  />
                </View>
              </TouchableWithoutFeedback>
            </View>
          </TouchableWithoutFeedback>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  flexOne: {
    flex: 1,
  },
  wrapper: {
    marginBottom: Spacing.md,
  },
  label: {
    fontFamily: Typography.fontFamily.sans,
    fontSize: Typography.fontSize.xs,
    fontWeight: Typography.fontWeight.bold,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    marginBottom: Spacing.xs,
  },
  trigger: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderRadius: Radius.lg,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.md,
    gap: Spacing.sm,
  },
  triggerDisabled: {
    opacity: 0.55,
  },
  triggerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    flex: 1,
  },
  triggerText: {
    fontFamily: Typography.fontFamily.sans,
    fontSize: Typography.fontSize.sm,
    flex: 1,
  },
  errorText: {
    fontSize: Typography.fontSize.xs,
    color: '#DC2626',
    marginTop: 4,
  },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'flex-end',
  },
  sheet: {
    borderTopLeftRadius: Radius.xxl,
    borderTopRightRadius: Radius.xxl,
    maxHeight: '75%',
    paddingTop: Spacing.md,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.xl,
    paddingBottom: Spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  sheetTitle: {
    fontFamily: Typography.fontFamily.brand,
    fontSize: Typography.fontSize.md,
    fontWeight: Typography.fontWeight.bold,
  },
  closeBtn: {
    padding: Spacing.xs,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    marginHorizontal: Spacing.xl,
    marginTop: Spacing.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs + 2,
    borderRadius: Radius.md,
    borderWidth: 1,
  },
  searchInput: {
    flex: 1,
    fontSize: Typography.fontSize.sm,
    paddingVertical: 4,
  },
  list: {
    marginTop: Spacing.sm,
    paddingHorizontal: Spacing.md,
  },
  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderRadius: Radius.md,
  },
  optionDisabled: {
    opacity: 0.45,
  },
  optionLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    flex: 1,
    marginRight: Spacing.sm,
  },
  optionLabel: {
    fontFamily: Typography.fontFamily.sans,
    fontSize: Typography.fontSize.sm,
    fontWeight: Typography.fontWeight.semiBold,
  },
  optionSub: {
    fontFamily: Typography.fontFamily.sans,
    fontSize: Typography.fontSize.xs,
    marginTop: 2,
  },
  emptyWrap: {
    padding: Spacing.xl,
    alignItems: 'center',
  },
  emptyText: {
    fontSize: Typography.fontSize.sm,
  },
});
