import { ProfileItem, UserProfileData } from '../types/profile.types';

export const PROFILE_USER: UserProfileData = {
  id: 'usr-1',
  name: 'Arsalan Ansari',
  username: '@arsalanx',
  avatar: require('@/assets/images/avatars/arsalan.jpg'),
  isVerified: true,
  stats: {
    swaps: 12,
    listings: 4,
    location: '2.3 km',
  },
};

export const MY_ITEMS: ProfileItem[] = [
  {
    id: 'prof-1',
    title: 'Nike Hoodie',
    size: 'Size L',
    condition: 'Good Condition',
    swapsCount: 8,
    image: require('@/assets/images/products/hoodie.jpg'),
  },
  {
    id: 'prof-2',
    title: 'Air Force 1',
    size: 'Size 9',
    condition: 'Like New',
    swapsCount: 10,
    image: require('@/assets/images/products/sneakers.jpg'),
  },
  {
    id: 'prof-3',
    title: 'Coach Bag',
    size: 'Size One Size',
    condition: 'Excellent',
    swapsCount: 14,
    image: require('@/assets/images/products/tote_bag.jpg'),
  },
  {
    id: 'prof-4',
    title: 'Denim Jacket',
    size: 'Size M',
    condition: 'Good Condition',
    swapsCount: 11,
    image: require('@/assets/images/products/denim_jacket.jpg'),
  },
];

export const SAVED_ITEMS: ProfileItem[] = [
  {
    id: 'saved-1',
    title: 'Zara Knit Sweater',
    size: 'Size M',
    condition: 'Like New',
    swapsCount: 12,
    image: require('@/assets/images/products/sweater.jpg'),
  },
  {
    id: 'saved-2',
    title: 'Classic Blue Oxford',
    size: 'Size M',
    condition: 'Like New',
    swapsCount: 8,
    image: require('@/assets/images/products/blue_shirt.jpg'),
  },
  {
    id: 'saved-3',
    title: 'Sunglasses',
    size: 'One Size',
    condition: 'Excellent',
    swapsCount: 7,
    image: require('@/assets/images/products/sunglasses.jpg'),
  },
];
