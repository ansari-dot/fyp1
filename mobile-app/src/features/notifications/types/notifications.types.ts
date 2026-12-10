import { ImageSourcePropType } from 'react-native';

export type NotificationType =
  | 'swap_request'
  | 'swap_accepted'
  | 'swap_rejected'
  | 'listing_update'
  | 'account';

export interface NotificationItem {
  id: string;
  type: NotificationType;
  title: string;
  message: string;
  timeAgo: string;
  section: 'Today' | 'Yesterday' | 'Earlier';
  isRead: boolean;
  avatar?: ImageSourcePropType;
  targetRoute?: string;
}
