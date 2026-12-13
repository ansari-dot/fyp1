import { apiClient } from '@/services/api/apiClient';
import { FALLBACK_AVATAR_IMAGE, resolveImageSource } from '@/services/api/itemMapper';
import { Conversation, Message } from '../types/messaging.types';

function formatMessageTime(iso?: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export function mapRawMessage(raw: any, myUserId: number, fallbackConvId?: string): Message {
  const createdAt = raw.createdAt || new Date().toISOString();
  const senderIdNum = Number(raw.senderId ?? raw.sender?.id ?? 0);
  return {
    id: String(raw.id),
    conversationId: String(raw.conversationId || fallbackConvId || ''),
    senderId: String(senderIdNum),
    text: String(raw.message || ''),
    attachmentUrl: raw.attachmentUrl || undefined,
    isMine: senderIdNum === Number(myUserId),
    isRead: Boolean(raw.isRead),
    timestamp: formatMessageTime(createdAt),
    createdAt,
  };
}

function mapRawConversation(raw: any, myUserId: number): Conversation {
  const swap = raw.swapRequest || {};
  const isSender = Number(swap.senderId) === Number(myUserId);
  const partnerRaw = isSender ? swap.receiver : swap.sender;
  const partnerId = partnerRaw?.id ? String(partnerRaw.id) : '';
  const partnerName = String(partnerRaw?.name || 'ReWearX Member');
  const lastMsgObj = raw.lastMessage;
  const lastTimestamp =
    lastMsgObj?.createdAt || raw.lastMessageAt || raw.createdAt || new Date().toISOString();

  return {
    id: String(raw.id),
    participant: {
      id: partnerId,
      name: partnerName,
      username: `@${partnerName.toLowerCase().replace(/\s+/g, '')}`,
      avatar: resolveImageSource(partnerRaw?.profileImage, FALLBACK_AVATAR_IMAGE),
      isOnline: Boolean(partnerRaw?.isOnline ?? raw.isOnline ?? false),
    },
    lastMessage: lastMsgObj?.message ? String(lastMsgObj.message) : 'Swap chat started',
    lastMessageTime: formatMessageTime(lastTimestamp),
    lastMessageTimestamp: lastTimestamp,
    unreadCount: Number(raw.unreadCount || 0),
  };
}

export class MessagingService {
  public static async getConversations(myUserId: number): Promise<Conversation[]> {
    const rows = await apiClient.get<any[]>('/conversations?limit=50');
    if (!Array.isArray(rows)) return [];
    return rows.map((r) => mapRawConversation(r, myUserId));
  }

  public static async getMessages(
    conversationId: string,
    myUserId: number,
    page = 1,
    limit = 50
  ): Promise<Message[]> {
    const rows = await apiClient.get<any[]>(
      `/conversations/${conversationId}/messages?page=${page}&limit=${limit}`
    );
    if (!Array.isArray(rows)) return [];
    return rows.map((r) => mapRawMessage(r, myUserId, conversationId));
  }

  public static async sendMessage(
    conversationId: string,
    myUserId: number,
    text: string,
    attachmentUrl?: string
  ): Promise<Message> {
    const saved = await apiClient.post<any>(`/conversations/${conversationId}/messages`, {
      message: text.trim(),
      ...(attachmentUrl ? { attachmentUrl } : {}),
    });
    return mapRawMessage(saved, myUserId, conversationId);
  }

  public static async markConversationRead(conversationId: string): Promise<void> {
    await apiClient.put(`/conversations/${conversationId}/read`);
  }

  public static async blockUser(userId: string): Promise<void> {
    await apiClient.post(`/users/${userId}/block`, { reason: 'Blocked via chat menu' });
  }
}
