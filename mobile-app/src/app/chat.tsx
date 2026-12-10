import React from 'react';
import { MessagesScreen } from '@/features/messaging/screens/MessagesScreen';
import { LoginScreen } from '@/features/auth/screens/LoginScreen';
import { useAuthStore } from '@/features/auth/store/auth.store';

export default function ChatRoute() {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  if (!isAuthenticated) return <LoginScreen />;
  return <MessagesScreen />;
}
