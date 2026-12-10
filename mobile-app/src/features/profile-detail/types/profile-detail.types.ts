import { ImageSourcePropType } from 'react-native';

export interface UserDetailProfile {
  id: string;
  name: string;
  username: string;
  email: string;
  phone: string;
  bio: string;
  location: string;
  avatar: ImageSourcePropType;
  topSize: string;
  bottomSize: string;
  shoeSize: string;
  swapsCount: number;
  listingsCount: number;
  rating: number;
  memberSince: string;
}
