import { SwapItem, SwapStatus } from '../types/swaps.types';

export const SWAP_STATUS_TABS: { id: SwapStatus; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'pending', label: 'Pending' },
  { id: 'accepted', label: 'Accepted' },
  { id: 'completed', label: 'Completed' },
];

export const INITIAL_SWAPS: SwapItem[] = [
  {
    id: 'swap-1',
    senderName: 'Hamza R.',
    senderAvatar: require('@/assets/images/avatars/hamza.jpg'),
    myItem: {
      title: 'Nike Hoodie',
      size: 'Size L',
      condition: 'Good Condition',
      image: require('@/assets/images/products/hoodie.jpg'),
    },
    theirItem: {
      title: 'Vintage Denim Jacket',
      size: 'Size M',
      condition: 'Good Condition',
      image: require('@/assets/images/products/denim_jacket.jpg'),
    },
    status: 'pending',
    isIncoming: true,
    message: 'Hey Arsalan, would love to trade my denim jacket for your green hoodie!',
    createdAt: '2 hours ago',
  },
  {
    id: 'swap-2',
    senderName: 'Ayesha K.',
    senderAvatar: require('@/assets/images/avatars/ayesha.jpg'),
    myItem: {
      title: 'Coach Handbag',
      size: 'One Size',
      condition: 'Excellent',
      image: require('@/assets/images/products/tote_bag.jpg'),
    },
    theirItem: {
      title: 'Zara Knit Sweater',
      size: 'Size M',
      condition: 'Like New',
      image: require('@/assets/images/products/sweater.jpg'),
    },
    status: 'accepted',
    isIncoming: false,
    message: 'Accepted! Let us coordinate meetup at Islamabad Blue Area.',
    createdAt: 'Yesterday',
  },
  {
    id: 'swap-3',
    senderName: 'Bilal M.',
    senderAvatar: require('@/assets/images/avatars/arsalan.jpg'),
    myItem: {
      title: 'Nike Air Force 1',
      size: 'Size 9',
      condition: 'Like New',
      image: require('@/assets/images/products/sneakers.jpg'),
    },
    theirItem: {
      title: 'H&M Linen Shirt',
      size: 'Size M',
      condition: 'Like New',
      image: require('@/assets/images/products/blue_shirt.jpg'),
    },
    status: 'completed',
    isIncoming: true,
    message: 'Swap completed! Items exchanged successfully.',
    createdAt: 'May 20, 2026',
  },
];
