import { ImageSourcePropType } from 'react-native';

export interface PublicUserStats {
  activeListings: number;
  completedSwaps: number;
  avgRating: number | null;
  reviewCount: number;
}

export interface PublicUserProfile {
  id: number;
  name: string;
  avatar: ImageSourcePropType;
  bio?: string | null;
  location?: string | null;
  isProfilePublic: boolean;
  showDistance: boolean;
  isVerified: boolean;
  joinedLabel: string;
  stats: PublicUserStats;
}

export interface PublicUserListing {
  id: string;
  title: string;
  size: string;
  condition: string;
  image: ImageSourcePropType;
  status: string;
}

export interface PublicUserReview {
  id: string;
  reviewerName: string;
  reviewerAvatar: ImageSourcePropType;
  rating: number;
  comment: string;
  createdAt: string;
}
