import { ImageSourcePropType } from 'react-native';

export type ListingStatus = 'all' | 'available' | 'pending' | 'swapped';

export interface ListingItem {
  id: string;
  title: string;
  size: string;
  condition: string;
  category: string;
  status: 'available' | 'pending' | 'swapped';
  swapsCount: number;
  viewCount: number;
  image: ImageSourcePropType;
  createdAt: string;
}
