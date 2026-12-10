import { ListingItem, ListingStatus } from '../types/listings.types';

export const LISTING_STATUS_TABS: { id: ListingStatus; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'available', label: 'Active' },
  { id: 'pending', label: 'Pending' },
  { id: 'swapped', label: 'Swapped' },
];

export const INITIAL_LISTINGS: ListingItem[] = [
  {
    id: 'list-1',
    title: 'Nike Hoodie',
    size: 'Size L',
    condition: 'Good Condition',
    category: 'Men',
    status: 'available',
    swapsCount: 8,
    viewCount: 42,
    image: require('@/assets/images/products/hoodie.jpg'),
    createdAt: '2 days ago',
  },
  {
    id: 'list-2',
    title: 'Air Force 1',
    size: 'Size 9',
    condition: 'Like New',
    category: 'Shoes',
    status: 'available',
    swapsCount: 10,
    viewCount: 68,
    image: require('@/assets/images/products/sneakers.jpg'),
    createdAt: '5 days ago',
  },
  {
    id: 'list-3',
    title: 'Coach Bag',
    size: 'One Size',
    condition: 'Excellent',
    category: 'Accessories',
    status: 'pending',
    swapsCount: 14,
    viewCount: 95,
    image: require('@/assets/images/products/tote_bag.jpg'),
    createdAt: '1 week ago',
  },
  {
    id: 'list-4',
    title: 'Denim Jacket',
    size: 'Size M',
    condition: 'Good Condition',
    category: 'Vintage',
    status: 'swapped',
    swapsCount: 11,
    viewCount: 110,
    image: require('@/assets/images/products/denim_jacket.jpg'),
    createdAt: '2 weeks ago',
  },
];
