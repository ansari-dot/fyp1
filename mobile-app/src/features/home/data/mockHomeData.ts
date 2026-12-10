import {
  Category,
  NearbySwapItem,
  Product,
  PromotionalBannerData,
  UserProfile,
} from '../types';

export const mockUserProfile: UserProfile = {
  name: 'Arsalan',
  greeting: 'Good morning,',
  avatar: require('@/assets/images/avatars/arsalan.jpg'),
  hasUnreadNotifications: true,
};

export const mockCategories: Category[] = [
  { id: '1', name: 'Women', iconType: 'dress' },
  { id: '2', name: 'Men', iconType: 'shirt' },
  { id: '3', name: 'Shoes', iconType: 'shoes' },
  { id: '4', name: 'Accessories', iconType: 'bag' },
  { id: '5', name: 'Vintage', iconType: 'hanger' },
];

export const mockBanners: PromotionalBannerData[] = [
  {
    id: 'b1',
    tag: '✦ AI Match',
    title: 'Swap something\nyou love',
    description: 'Give your clothes a second life\nand find something new.',
    ctaText: 'Explore swaps →',
    image: require('@/assets/images/banner1.png'),
  },
  {
    id: 'b2',
    tag: 'Preloved Fashion',
    title: 'Swap Your\nWardrobe',
    description: 'Zero cash required. Exchange\nvintage & designer pieces.',
    ctaText: 'Browse fashion →',
    image: require('@/assets/images/banner2.png'),
  },
  {
    id: 'b3',
    tag: 'Smart Matching',
    title: 'Find Fair\nTrades Fast',
    description: 'Our AI engine scans listings\nto match items you desire.',
    ctaText: 'Try AI matcher →',
    image: require('@/assets/images/banner3.png'),
  },
  {
    id: 'b4',
    tag: 'Sustainable & Circular',
    title: 'Give Clothes\nA Second Life',
    description: 'Trade directly with verified\nmembers nationwide.',
    ctaText: 'How it works →',
    image: require('@/assets/images/banner4.png'),
  },
];

export const mockRecommendedProducts: Product[] = [
  {
    id: 'rec-1',
    title: 'Zara Knit Sweater',
    size: 'Size M',
    condition: 'Like New',
    swapsCount: 12,
    image: require('@/assets/images/products/sweater.jpg'),
    isFavorite: false,
    owner: {
      name: 'Ayesha K.',
      avatar: require('@/assets/images/avatars/ayesha.jpg'),
      distance: '2.3 km away',
    },
  },
  {
    id: 'rec-2',
    title: "Levi's Denim Jacket",
    size: 'Size L',
    condition: 'Good Condition',
    swapsCount: 18,
    image: require('@/assets/images/products/denim_jacket.jpg'),
    isFavorite: false,
    owner: {
      name: 'Hamza R.',
      avatar: require('@/assets/images/avatars/hamza.jpg'),
      distance: '4.1 km away',
    },
  },
];

export const mockNearbySwaps: NearbySwapItem[] = [
  {
    id: 'near-1',
    title: 'Olive Green Hoodie',
    image: require('@/assets/images/products/hoodie.jpg'),
    isFavorite: false,
  },
  {
    id: 'near-2',
    title: 'Beige Leather Tote',
    image: require('@/assets/images/products/tote_bag.jpg'),
    isFavorite: false,
  },
  {
    id: 'near-3',
    title: 'White Chunky Sneakers',
    image: require('@/assets/images/products/sneakers.jpg'),
    isFavorite: false,
  },
  {
    id: 'near-4',
    title: 'Classic Blue Oxford Shirt',
    image: require('@/assets/images/products/blue_shirt.jpg'),
    isFavorite: false,
  },
];
