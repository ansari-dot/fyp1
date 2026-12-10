import { ImageSourcePropType } from 'react-native';

export type ItemCondition = 'New' | 'Like New' | 'Excellent' | 'Good Condition' | 'Fair';

export interface ItemDetailOwner {
  id: string;
  name: string;
  username?: string;
  avatar: ImageSourcePropType;
  rating: number;
  reviewCount: number;
  swapsCompleted: number;
  location: string;
  distance: string;
  isFollowing?: boolean;
}

export interface ItemDetailModel {
  id: string;
  title: string;
  description: string;
  images: ImageSourcePropType[];
  category: string;
  size: string;
  condition: ItemCondition;
  swapsCount: number;
  brand?: string;
  color?: string;
  gender?: 'Male' | 'Female' | 'Unisex';
  sleeveLength?: string;
  pattern?: string;
  occasion?: string;
  season?: string;
  productType?: string;
  department?: string;
  style?: string;
  fit?: string;
  neckline?: string;
  length?: string;
  pieceCount?: string;
  location: string;
  meetupRange: string;
  isAvailable: boolean;
  status: 'available' | 'pending' | 'swapped' | 'unavailable';
  isFavorite: boolean;
  owner: ItemDetailOwner;
}

export interface MySwapOfferItem {
  id: string;
  title: string;
  size: string;
  condition: string;
  image: ImageSourcePropType;
}
