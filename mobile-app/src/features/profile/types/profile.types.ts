import { ImageSourcePropType } from 'react-native';
import { ReviewCardItem } from '@/components/ReviewCard';

export type ProfileTabType = 'items' | 'saved' | 'reviews';

export interface ProfileStats {
  swaps: number;
  listings: number;
  location: string;
  avgRating?: number | null;
  reviewCount?: number;
}

export interface UserProfileData {
  id: string;
  name: string;
  username: string;
  avatar: ImageSourcePropType;
  isVerified: boolean;
  stats: ProfileStats;
}

export interface ProfileItem {
  id: string;
  title: string;
  size: string;
  condition: string;
  swapsCount: number;
  image: ImageSourcePropType;
}

export type ProfileReview = ReviewCardItem;

export interface ProfileReviewsResult {
  items: ProfileReview[];
  avgRating: number | null;
  totalReviews: number;
  currentPage: number;
  totalPages: number;
}
