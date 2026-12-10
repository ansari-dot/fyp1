import { io, Socket } from 'socket.io-client';
import { API_BASE_URL } from '../api/apiConfig';
import { getAccessToken } from '../api/apiClient';

function resolveSocketOrigin(): string {
  return API_BASE_URL.replace(/\/api\/v\d+\/?$/i, '').replace(/\/+$/, '');
}

class SocketService {
  private socket: Socket | null = null;
  private connectingPromise: Promise<Socket | null> | null = null;
  private joinedRooms = new Set<number>();

  private bindCoreHandlers(client: Socket): void {
    client.off('connect');
    client.on('connect', () => {
      // Automatically rejoin active rooms after network interruption or reconnect
      for (const roomId of this.joinedRooms) {
        client.emit('join-room', { conversationId: roomId });
      }
    });
  }

  public async connect(): Promise<Socket | null> {
    if (this.socket?.connected) {
      return this.socket;
    }

    if (this.connectingPromise) {
      return this.connectingPromise;
    }

    this.connectingPromise = (async () => {
      try {
        const token = await getAccessToken();
        if (!token) return null;

        if (this.socket) {
          this.socket.auth = { token };
          this.bindCoreHandlers(this.socket);
          if (!this.socket.connected) {
            this.socket.connect();
          }
          return this.socket;
        }

        const origin = resolveSocketOrigin();
        const client = io(origin, {
          auth: { token },
          transports: ['websocket'],
          reconnection: true,
          reconnectionAttempts: Infinity,
          reconnectionDelay: 1000,
          reconnectionDelayMax: 10000,
        });

        this.bindCoreHandlers(client);
        this.socket = client;
        return client;
      } finally {
        this.connectingPromise = null;
      }
    })();

    return this.connectingPromise;
  }

  public async ensureConnected(): Promise<Socket | null> {
    const token = await getAccessToken();
    if (!token) {
      this.disconnect();
      return null;
    }
    if (this.socket && this.socket.connected) {
      return this.socket;
    }
    return this.connect();
  }

  public disconnect(): void {
    this.joinedRooms.clear();
    if (this.socket) {
      this.socket.removeAllListeners();
      this.socket.disconnect();
      this.socket = null;
    }
  }

  public getSocket(): Socket | null {
    return this.socket;
  }

  public async joinRoom(conversationId: string | number): Promise<void> {
    const numericId = Number(conversationId);
    if (!Number.isInteger(numericId) || numericId <= 0) return;

    this.joinedRooms.add(numericId);
    const s = await this.connect();
    if (!s || !s.connected) return;
    s.emit('join-room', { conversationId: numericId });
  }

  public leaveRoom(conversationId: string | number): void {
    const numericId = Number(conversationId);
    if (!Number.isInteger(numericId) || numericId <= 0) return;

    this.joinedRooms.delete(numericId);
    if (this.socket?.connected) {
      this.socket.emit('leave-room', { conversationId: numericId });
    }
  }

  public emitTyping(conversationId: string | number): void {
    const numericId = Number(conversationId);
    if (!this.socket?.connected || !Number.isInteger(numericId)) return;
    this.socket.emit('typing', { conversationId: numericId });
  }

  public emitStopTyping(conversationId: string | number): void {
    const numericId = Number(conversationId);
    if (!this.socket?.connected || !Number.isInteger(numericId)) return;
    this.socket.emit('stop-typing', { conversationId: numericId });
  }

  public emitMessageRead(conversationId: string | number, messageId?: string | number): void {
    const numericId = Number(conversationId);
    if (!this.socket?.connected || !Number.isInteger(numericId)) return;
    this.socket.emit('message-read', {
      conversationId: numericId,
      ...(messageId ? { messageId: Number(messageId) } : {}),
    });
  }
}

export const socketService = new SocketService();
