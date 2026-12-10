import React, { useState, useMemo } from 'react';
import {
  Dimensions,
  FlatList,
  Modal,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  TouchableWithoutFeedback,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '@/theme/colors';
import { Typography } from '@/theme/typography';
import { Radius } from '@/theme/radius';
import { Spacing } from '@/theme/spacing';
import { SelectOption } from '../types/sell-swap.types';

const { height: SCREEN_HEIGHT } = Dimensions.get('window');

interface SelectionModalProps {
  visible: boolean;
  title: string;
  options: (string | SelectOption)[];
  selectedValue: string;
  onSelect: (value: string, label?: string) => void;
  onClose: () => void;
  showSearch?: boolean;
}

export const SelectionModal: React.FC<SelectionModalProps> = ({
  visible,
  title,
  options,
  selectedValue,
  onSelect,
  onClose,
  showSearch = false,
}) => {
  const insets = useSafeAreaInsets();
  const [search, setSearch] = useState('');

  const normalizedOptions: SelectOption[] = useMemo(() => {
    return options.map((opt) =>
      typeof opt === 'string' ? { label: opt, value: opt } : opt
    );
  }, [options]);

  const filteredOptions = useMemo(() => {
    if (!search.trim()) return normalizedOptions;
    const q = search.toLowerCase();
    return normalizedOptions.filter((opt) =>
      opt.label.toLowerCase().includes(q)
    );
  }, [normalizedOptions, search]);

  const handlePick = (opt: SelectOption) => {
    onSelect(opt.value, opt.label);
    onClose();
    setSearch('');
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <TouchableWithoutFeedback onPress={onClose}>
        <View style={styles.overlay}>
          <TouchableWithoutFeedback>
            <View
              style={[
                styles.sheet,
                { paddingBottom: Math.max(insets.bottom, Spacing.lg) },
              ]}
            >
              {/* Drag Handle */}
              <View style={styles.handleContainer}>
                <View style={styles.handle} />
              </View>

              {/* Title Header */}
              <View style={styles.header}>
                <Text style={styles.title}>{title}</Text>
                <TouchableOpacity
                  onPress={onClose}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  <Ionicons name="close" size={24} color={Colors.text} />
                </TouchableOpacity>
              </View>

              {/* Search Bar if needed */}
              {showSearch && (
                <View style={styles.searchContainer}>
                  <Ionicons name="search" size={16} color="#9C988F" />
                  <TextInput
                    style={styles.searchInput}
                    placeholder={`Search ${title.toLowerCase()}...`}
                    placeholderTextColor="#9C988F"
                    value={search}
                    onChangeText={setSearch}
                  />
                  {search.length > 0 && (
                    <TouchableOpacity onPress={() => setSearch('')}>
                      <Ionicons name="close-circle" size={16} color="#9C988F" />
                    </TouchableOpacity>
                  )}
                </View>
              )}

              {/* Options List */}
              <FlatList
                data={filteredOptions}
                keyExtractor={(item) => item.value}
                showsVerticalScrollIndicator={false}
                style={styles.list}
                renderItem={({ item }) => {
                  const isSelected = selectedValue === item.value || selectedValue === item.label;
                  return (
                    <TouchableOpacity
                      onPress={() => handlePick(item)}
                      style={[styles.optionRow, isSelected && styles.optionRowSelected]}
                      activeOpacity={0.7}
                    >
                      <Text
                        style={[
                          styles.optionLabel,
                          isSelected && styles.optionLabelSelected,
                        ]}
                      >
                        {item.label}
                      </Text>
                      {isSelected && (
                        <Ionicons name="checkmark" size={20} color="#2D4A3E" />
                      )}
                    </TouchableOpacity>
                  );
                }}
              />
            </View>
          </TouchableWithoutFeedback>
        </View>
      </TouchableWithoutFeedback>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
    justifyContent: 'flex-end',
  },
  sheet: {
    maxHeight: SCREEN_HEIGHT * 0.75,
    backgroundColor: Colors.background,
    borderTopLeftRadius: Radius.xxl,
    borderTopRightRadius: Radius.xxl,
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.sm,
  },
  handleContainer: {
    alignItems: 'center',
    paddingVertical: 8,
  },
  handle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#D6D0C4',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: Spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Colors.borderLight,
  },
  title: {
    fontFamily: Typography.fontFamily.sans,
    fontSize: Typography.fontSize.lg,
    fontWeight: Typography.fontWeight.bold,
    color: Colors.text,
  },
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FAF8F5',
    borderWidth: 1,
    borderColor: '#E8E3D9',
    borderRadius: Radius.md,
    paddingHorizontal: 12,
    height: 42,
    marginTop: Spacing.sm,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontFamily: Typography.fontFamily.sans,
    fontSize: 14,
    color: Colors.text,
    padding: 0,
  },
  list: {
    marginTop: Spacing.sm,
  },
  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
    paddingHorizontal: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#F0ECE4',
  },
  optionRowSelected: {
    backgroundColor: '#F3EFE8',
    borderRadius: Radius.sm,
  },
  optionLabel: {
    fontFamily: Typography.fontFamily.sans,
    fontSize: 15,
    color: Colors.text,
    fontWeight: '500',
  },
  optionLabelSelected: {
    fontWeight: '700',
    color: '#2D4A3E',
  },
});
