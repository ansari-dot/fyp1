import { create } from 'zustand';
import { apiClient } from '@/services/api/apiClient';
import {
  DiscoverCategory,
  ProductCondition,
  SortOption,
} from '../types/discover.types';

interface DiscoverState {
  activeCategory: DiscoverCategory;
  selectedCategoryId: number | null;
  sortBy: SortOption;
  conditionFilter: ProductCondition | null;
  maxDistanceKm: number | null;
  searchQuery: string;
  favoriteIds: string[];
  isFilterModalOpen: boolean;

  setActiveCategory: (category: DiscoverCategory) => void;
  setSelectedCategoryId: (categoryId: number | null) => void;
  setSortBy: (sortBy: SortOption) => void;
  setConditionFilter: (condition: ProductCondition | null) => void;
  setMaxDistanceKm: (maxDistanceKm: number | null) => void;
  setSearchQuery: (query: string) => void;
  setFavoriteIds: (ids: string[]) => void;
  syncFavorites: () => Promise<void>;
  toggleFavorite: (productId: string) => Promise<void>;
  openFilterModal: () => void;
  closeFilterModal: () => void;
  resetFilters: () => void;
}

export const useDiscoverStore = create<DiscoverState>((set, get) => ({
  activeCategory: 'All',
  selectedCategoryId: null,
  sortBy: 'recent',
  conditionFilter: null,
  maxDistanceKm: null,
  searchQuery: '',
  favoriteIds: [],
  isFilterModalOpen: false,

  setActiveCategory: (category) => set({ activeCategory: category, selectedCategoryId: null }),

  setSelectedCategoryId: (selectedCategoryId) => set({ selectedCategoryId }),

  setSortBy: (sortBy) => set({ sortBy }),

  setConditionFilter: (conditionFilter) => set({ conditionFilter }),

  setMaxDistanceKm: (maxDistanceKm) => set({ maxDistanceKm }),

  setSearchQuery: (searchQuery) => set({ searchQuery }),

  setFavoriteIds: (favoriteIds) => set({ favoriteIds }),

  syncFavorites: async () => {
    try {
      const saved = await apiClient.get<any[]>('/saved?limit=100');
      if (Array.isArray(saved)) {
        set({ favoriteIds: saved.map((item) => String(item.id)).filter(Boolean) });
      }
    } catch {
      // Keep current state cleanly if offline
    }
  },

  toggleFavorite: async (productId) => {
    const currentFavorites = get().favoriteIds;
    const exists = currentFavorites.includes(productId);
    const optimistic = exists
      ? currentFavorites.filter((id) => id !== productId)
      : [...currentFavorites, productId];
    set({ favoriteIds: optimistic });

    try {
      if (exists) {
        await apiClient.delete(`/saved/${productId}`);
      } else {
        await apiClient.post(`/saved/${productId}`);
      }
    } catch {
      // Roll back optimistic toggle on server failure
      set({ favoriteIds: currentFavorites });
    }
  },

  openFilterModal: () => set({ isFilterModalOpen: true }),

  closeFilterModal: () => set({ isFilterModalOpen: false }),

  resetFilters: () =>
    set({
      activeCategory: 'All',
      selectedCategoryId: null,
      sortBy: 'recent',
      conditionFilter: null,
      maxDistanceKm: null,
      searchQuery: '',
    }),
}));
