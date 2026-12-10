import { ImageSourcePropType } from 'react-native';

export type DiscoverCategory =
  | 'All'
  | 'Women'
  | 'Men'
  | 'Shoes'
  | 'Accessories'
  | 'Vintage';

export type SortOption = 'recent' | 'nearest' | 'most_swapped';

export type ProductCondition =
  | 'New'
  | 'Like New'
  | 'Excellent'
  | 'Good Condition'
  | 'Fair';

export interface DiscoverProduct {
  id: string;
  title: string;
  category: DiscoverCategory;
  size: string;
  condition: ProductCondition;
  distanceKm: number;
  distanceLabel: string;
  swapsCount: number;
  image: ImageSourcePropType;
  isFavorite?: boolean;
  createdAt?: string;
}

export interface DiscoverFilterCriteria {
  category: DiscoverCategory;
  condition?: ProductCondition | null;
  maxDistanceKm?: number | null;
  sortBy: SortOption;
  searchQuery?: string;
}
