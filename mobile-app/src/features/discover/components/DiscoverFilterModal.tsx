import React, { useState, useEffect } from 'react';
import {
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  TouchableWithoutFeedback,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  ProductCondition,
  SortOption,
} from '../types/discover.types';
import { SORT_OPTIONS } from '../constants/discover.constants';
import { Colors } from '@/theme/colors';
import { Typography } from '@/theme/typography';
import { Radius } from '@/theme/radius';
import { Spacing } from '@/theme/spacing';

interface DiscoverFilterModalProps {
  visible: boolean;
  onClose: () => void;
  currentSortBy: SortOption;
  currentCondition: ProductCondition | null;
  currentMaxDistance: number | null;
  onApply: (filters: {
    sortBy: SortOption;
    condition: ProductCondition | null;
    maxDistanceKm: number | null;
  }) => void;
  onReset: () => void;
}

const CONDITIONS: (ProductCondition | 'All')[] = [
  'All',
  'New',
  'Like New',
  'Excellent',
  'Good Condition',
  'Fair',
];

const DISTANCES: { label: string; value: number | null }[] = [
  { label: 'Any', value: null },
  { label: '5 km', value: 5 },
  { label: '10 km', value: 10 },
  { label: '20 km', value: 20 },
  { label: '50 km', value: 50 },
  { label: '100 km', value: 100 },
];

export const DiscoverFilterModal: React.FC<DiscoverFilterModalProps> = ({
  visible,
  onClose,
  currentSortBy,
  currentCondition,
  currentMaxDistance,
  onApply,
  onReset,
}) => {
  const [selectedSort, setSelectedSort] = useState<SortOption>(currentSortBy);
  const [selectedCondition, setSelectedCondition] = useState<ProductCondition | null>(
    currentCondition
  );
  const [selectedDistance, setSelectedDistance] = useState<number | null>(
    currentMaxDistance
  );

  useEffect(() => {
    setSelectedSort(currentSortBy);
    setSelectedCondition(currentCondition);
    setSelectedDistance(currentMaxDistance);
  }, [currentSortBy, currentCondition, currentMaxDistance, visible]);

  const handleApply = () => {
    onApply({
      sortBy: selectedSort,
      condition: selectedCondition,
      maxDistanceKm: selectedDistance,
    });
    onClose();
  };

  const handleReset = () => {
    setSelectedSort('recent');
    setSelectedCondition(null);
    setSelectedDistance(null);
    onReset();
    onClose();
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <TouchableWithoutFeedback onPress={onClose}>
        <View style={styles.backdrop}>
          <TouchableWithoutFeedback>
            <View style={styles.sheetContainer}>
              {/* Header */}
              <View style={styles.header}>
                <Text style={styles.headerTitle}>Filter & Sort</Text>
                <TouchableOpacity
                  onPress={onClose}
                  style={styles.closeButton}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  <Ionicons name="close" size={24} color={Colors.text} />
                </TouchableOpacity>
              </View>

              <ScrollView
                style={styles.content}
                showsVerticalScrollIndicator={false}
              >
                {/* Sort Option Section */}
                <Text style={styles.sectionTitle}>Sort By</Text>
                <View style={styles.chipsRow}>
                  {SORT_OPTIONS.map((item) => {
                    const isSelected = selectedSort === item.id;
                    return (
                      <TouchableOpacity
                        key={item.id}
                        style={[
                          styles.chip,
                          isSelected ? styles.chipActive : styles.chipInactive,
                        ]}
                        onPress={() => setSelectedSort(item.id)}
                        activeOpacity={0.7}
                      >
                        <Text
                          style={[
                            styles.chipText,
                            isSelected
                              ? styles.chipTextActive
                              : styles.chipTextInactive,
                          ]}
                        >
                          {item.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                {/* Condition Section */}
                <Text style={styles.sectionTitle}>Condition</Text>
                <View style={styles.chipsRow}>
                  {CONDITIONS.map((cond) => {
                    const isSelected =
                      cond === 'All'
                        ? selectedCondition === null
                        : selectedCondition === cond;
                    return (
                      <TouchableOpacity
                        key={cond}
                        style={[
                          styles.chip,
                          isSelected ? styles.chipActive : styles.chipInactive,
                        ]}
                        onPress={() =>
                          setSelectedCondition(cond === 'All' ? null : cond)
                        }
                        activeOpacity={0.7}
                      >
                        <Text
                          style={[
                            styles.chipText,
                            isSelected
                              ? styles.chipTextActive
                              : styles.chipTextInactive,
                          ]}
                        >
                          {cond}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                {/* Max Distance Section */}
                <Text style={styles.sectionTitle}>Distance</Text>
                <View style={styles.chipsRow}>
                  {DISTANCES.map((dist) => {
                    const isSelected = selectedDistance === dist.value;
                    return (
                      <TouchableOpacity
                        key={dist.label}
                        style={[
                          styles.chip,
                          isSelected ? styles.chipActive : styles.chipInactive,
                        ]}
                        onPress={() => setSelectedDistance(dist.value)}
                        activeOpacity={0.7}
                      >
                        <Text
                          style={[
                            styles.chipText,
                            isSelected
                              ? styles.chipTextActive
                              : styles.chipTextInactive,
                          ]}
                        >
                          {dist.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </ScrollView>

              {/* Action Buttons */}
              <View style={styles.actions}>
                <TouchableOpacity
                  style={styles.resetButton}
                  onPress={handleReset}
                  activeOpacity={0.7}
                >
                  <Text style={styles.resetButtonText}>Reset</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.applyButton}
                  onPress={handleApply}
                  activeOpacity={0.8}
                >
                  <Text style={styles.applyButtonText}>Apply</Text>
                </TouchableOpacity>
              </View>
            </View>
          </TouchableWithoutFeedback>
        </View>
      </TouchableWithoutFeedback>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
    justifyContent: 'flex-end',
  },
  sheetContainer: {
    backgroundColor: Colors.card,
    borderTopLeftRadius: Radius.xxl,
    borderTopRightRadius: Radius.xxl,
    paddingTop: Spacing.lg,
    paddingBottom: Spacing.xxl,
    maxHeight: '75%',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -3 },
    shadowOpacity: 0.1,
    shadowRadius: 10,
    elevation: 8,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.xl,
    paddingBottom: Spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderLight,
  },
  headerTitle: {
    fontFamily: Typography.fontFamily.brand,
    fontSize: Typography.fontSize.lg,
    fontWeight: Typography.fontWeight.bold,
    color: Colors.text,
  },
  closeButton: {
    padding: Spacing.xs,
  },
  content: {
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.md,
  },
  sectionTitle: {
    fontFamily: Typography.fontFamily.sans,
    fontSize: Typography.fontSize.sm,
    fontWeight: Typography.fontWeight.bold,
    color: Colors.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.8,
    marginTop: Spacing.md,
    marginBottom: Spacing.sm,
  },
  chipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
    marginBottom: Spacing.sm,
  },
  chip: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderRadius: Radius.full,
  },
  chipActive: {
    backgroundColor: Colors.primary,
  },
  chipInactive: {
    backgroundColor: Colors.cardSubtle,
    borderWidth: 1,
    borderColor: Colors.borderLight,
  },
  chipText: {
    fontSize: Typography.fontSize.sm,
    fontWeight: Typography.fontWeight.medium,
  },
  chipTextActive: {
    color: Colors.textLight,
  },
  chipTextInactive: {
    color: Colors.text,
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.lg,
    gap: Spacing.md,
    borderTopWidth: 1,
    borderTopColor: Colors.borderLight,
  },
  resetButton: {
    flex: 1,
    paddingVertical: Spacing.md,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radius.full,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  resetButtonText: {
    fontFamily: Typography.fontFamily.sans,
    fontSize: Typography.fontSize.base,
    fontWeight: Typography.fontWeight.semiBold,
    color: Colors.textSecondary,
  },
  applyButton: {
    flex: 2,
    backgroundColor: Colors.primary,
    paddingVertical: Spacing.md,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radius.full,
  },
  applyButtonText: {
    fontFamily: Typography.fontFamily.sans,
    fontSize: Typography.fontSize.base,
    fontWeight: Typography.fontWeight.semiBold,
    color: Colors.textLight,
  },
});
