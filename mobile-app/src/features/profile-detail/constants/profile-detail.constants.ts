import { UserDetailProfile } from '../types/profile-detail.types';

export const INITIAL_USER_DETAIL: UserDetailProfile = {
  id: 'usr-1',
  name: 'Arsalan Ansari',
  username: '@arsalanx',
  email: 'arsalan.ansari@example.com',
  phone: '+1 (555) 234-5678',
  bio: 'Sustainable fashion enthusiast & circular wardrobe advocate. Swapping vintage denim, streetwear & archival pieces.',
  location: 'Downtown (2.3 km away)',
  avatar: require('@/assets/images/avatars/arsalan.jpg'),
  topSize: 'Size L',
  bottomSize: 'Size M',
  shoeSize: 'Size 9',
  swapsCount: 12,
  listingsCount: 4,
  rating: 4.9,
  memberSince: 'May 2024',
};
