import { ImageSourcePropType } from 'react-native';

export type CategoryIconType = 'dress' | 'shirt' | 'shoes' | 'bag' | 'hanger';

export interface Category {
  id: string;
  name: string;
  iconType: CategoryIconType;
}

export interface ProductOwner {
  name: string;
  avatar: ImageSourcePropType;
  distance: string;
}

export interface Product {
  id: string;
  title: string;
  size: string;
  condition: string;
  swapsCount: number;
  image: ImageSourcePropType;
  owner: ProductOwner;
  isFavorite?: boolean;
}

export interface NearbySwapItem {
  id: string;
  title: string;
  image: ImageSourcePropType;
  isFavorite?: boolean;
}

export interface PromotionalBannerData {
  id: string;
  tag: string;
  title: string;
  description: string;
  ctaText: string;
  image: ImageSourcePropType;
}

export interface UserProfile {
  name: string;
  greeting: string;
  avatar: ImageSourcePropType;
  hasUnreadNotifications: boolean;
}

export interface SwapperOfWeekItem {
  id: string;
  name: string;
  username: string;
  avatar: ImageSourcePropType;
  swaps: number;
  rating: number;
  rank: number;
  badge: string;
}
