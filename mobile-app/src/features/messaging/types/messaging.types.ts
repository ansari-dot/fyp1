import { ImageSourcePropType } from 'react-native';

export interface Participant {
  id: string;
  name: string;
  username: string;
  avatar?: ImageSourcePropType;
  isOnline: boolean;
  lastSeen?: string;
}

export interface Message {
  id: string;
  conversationId: string;
  senderId: string;
  text: string;
  attachmentUrl?: string;
  isMine: boolean;
  isRead: boolean;
  timestamp: string;
  createdAt: string;
}

export interface Conversation {
  id: string;
  participant: Participant;
  lastMessage: string;
  lastMessageTime: string;
  lastMessageTimestamp: string;
  unreadCount: number;
}
