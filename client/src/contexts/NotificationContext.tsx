import React, { createContext, useContext, useEffect, useState, useCallback, ReactNode } from 'react';
import { io, Socket } from 'socket.io-client';
import { useAuth } from './AuthContext';
import { useToast } from './ToastContext';

export interface LiveNotification {
  id: string | number;
  type: string;
  title: string;
  message: string;
  data?: unknown;
  isRead: boolean;
  createdAt: string;
}

interface NotificationContextType {
  unreadCount: number;
  latestNotification: LiveNotification | null;
  browserPermission: NotificationPermission | 'unsupported';
  requestBrowserPermission: () => Promise<void>;
  decrementUnread: (by?: number) => void;
  resetUnread: () => void;
}

const NotificationContext = createContext<NotificationContextType>({
  unreadCount: 0,
  latestNotification: null,
  browserPermission: 'default',
  requestBrowserPermission: async () => {},
  decrementUnread: () => {},
  resetUnread: () => {},
});

export function useNotifications() {
  return useContext(NotificationContext);
}

const API_BASE = (import.meta as any).env?.VITE_API_URL || 'http://localhost:5000';
const SOCKET_URL = API_BASE.replace(/\/api\/?$/, '');

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

async function registerWebPush(token: string) {
  if (!('serviceWorker' in navigator) || !('PushManager' in window)) return;
  try {
    const reg = await navigator.serviceWorker.register('/sw.js');
    const keyRes = await fetch(`${SOCKET_URL}/api/notifications/web-push/public-key`);
    if (!keyRes.ok) return;
    const keyJson = await keyRes.json();
    const publicKey = keyJson?.data?.publicKey;
    if (!publicKey) return;

    let sub = await reg.pushManager.getSubscription();
    if (!sub) {
      sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(publicKey) as BufferSource,
      });
    }
    await fetch(`${SOCKET_URL}/api/notifications/web-push/subscribe`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ subscription: sub }),
    });
  } catch {
    // Ignore if browser blocks push or SW registration
  }
}

export function NotificationProvider({ children }: { children: ReactNode }) {
  const { user, isAuthenticated } = useAuth();
  const { toast } = useToast();
  const [unreadCount, setUnreadCount] = useState(0);
  const [latestNotification, setLatestNotification] = useState<LiveNotification | null>(null);
  const [browserPermission, setBrowserPermission] = useState<NotificationPermission | 'unsupported'>(() =>
    typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'unsupported'
  );

  const requestBrowserPermission = useCallback(async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    try {
      const perm = await Notification.requestPermission();
      setBrowserPermission(perm);
      if (perm === 'granted') {
        const token = localStorage.getItem('rewearx_token') || localStorage.getItem('token');
        if (token) await registerWebPush(token);
      }
    } catch {
      // Ignore permission prompt errors
    }
  }, []);

  const decrementUnread = useCallback((by = 1) => {
    setUnreadCount((prev) => Math.max(0, prev - by));
  }, []);

  const resetUnread = useCallback(() => {
    setUnreadCount(0);
  }, []);

  // Fetch initial unread count when authenticated
  useEffect(() => {
    if (!isAuthenticated) {
      setUnreadCount(0);
      return;
    }
    const token = localStorage.getItem('rewearx_token') || localStorage.getItem('token');
    if (!token) return;

    fetch(`${SOCKET_URL}/api/notifications/unread-count`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((res) => {
        const count = res?.data?.unread ?? res?.unread;
        if (typeof count === 'number') setUnreadCount(count);
      })
      .catch(() => {});

    if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
      registerWebPush(token);
    }
  }, [isAuthenticated]);

  // Connect to local Socket.IO notification engine
  useEffect(() => {
    if (!isAuthenticated || !user?.id) return;
    const token = localStorage.getItem('rewearx_token') || localStorage.getItem('token');
    if (!token) return;

    const socket: Socket = io(SOCKET_URL, {
      auth: { token },
      transports: ['websocket', 'polling'],
    });

    socket.on('notification', (payload: LiveNotification) => {
      setLatestNotification(payload);
      setUnreadCount((prev) => prev + 1);
      toast(`${payload.title}: ${payload.message}`, 'info');

      if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
        try {
          new Notification(payload.title || 'ReWearX', {
            body: payload.message,
            icon: '/assets/logo.png',
          });
        } catch {
          // Ignore desktop notification errors
        }
      }
    });

    return () => {
      socket.disconnect();
    };
  }, [isAuthenticated, user?.id, toast]);

  return (
    <NotificationContext.Provider
      value={{
        unreadCount,
        latestNotification,
        browserPermission,
        requestBrowserPermission,
        decrementUnread,
        resetUnread,
      }}
    >
      {children}
    </NotificationContext.Provider>
  );
}
