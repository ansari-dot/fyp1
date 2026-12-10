import { ImageSourcePropType } from 'react-native';

export type SwapStatus = 'all' | 'pending' | 'accepted' | 'completed';

export interface SwapPartyItem {
  id?: string;
  title: string;
  size: string;
  condition: string;
  image: ImageSourcePropType;
}

export interface SwapItem {
  id: string;
  counterpartyId?: number;
  conversationId?: string;
  senderName: string;
  senderAvatar: ImageSourcePropType;
  myItem: SwapPartyItem;
  theirItem: SwapPartyItem;
  status: 'pending' | 'accepted' | 'completed' | 'rejected' | 'cancelled';
  isIncoming: boolean;
  isConfirmedByMe?: boolean;
  hasReviewed?: boolean;
  message?: string;
  createdAt: string;
}
