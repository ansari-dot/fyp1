import { useMemo } from 'react';
import { useDiscoverStore } from '../store/discover.store';

export const useDiscoverFilters = () => {
  const activeCategory = useDiscoverStore((state) => state.activeCategory);
  const setActiveCategory = useDiscoverStore((state) => state.setActiveCategory);
  const sortBy = useDiscoverStore((state) => state.sortBy);
  const setSortBy = useDiscoverStore((state) => state.setSortBy);
  const conditionFilter = useDiscoverStore((state) => state.conditionFilter);
  const setConditionFilter = useDiscoverStore((state) => state.setConditionFilter);
  const maxDistanceKm = useDiscoverStore((state) => state.maxDistanceKm);
  const setMaxDistanceKm = useDiscoverStore((state) => state.setMaxDistanceKm);
  const isFilterModalOpen = useDiscoverStore((state) => state.isFilterModalOpen);
  const openFilterModal = useDiscoverStore((state) => state.openFilterModal);
  const closeFilterModal = useDiscoverStore((state) => state.closeFilterModal);
  const resetFilters = useDiscoverStore((state) => state.resetFilters);

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (activeCategory !== 'All') count++;
    if (conditionFilter !== null) count++;
    if (maxDistanceKm !== null) count++;
    if (sortBy !== 'recent') count++;
    return count;
  }, [activeCategory, conditionFilter, maxDistanceKm, sortBy]);

  return {
    activeCategory,
    setActiveCategory,
    sortBy,
    setSortBy,
    conditionFilter,
    setConditionFilter,
    maxDistanceKm,
    setMaxDistanceKm,
    isFilterModalOpen,
    openFilterModal,
    closeFilterModal,
    resetFilters,
    activeFilterCount,
  };
};
