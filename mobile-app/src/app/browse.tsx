import React from 'react';
import { DiscoverScreen } from '@/features/discover/screens/DiscoverScreen';
import { LoginScreen } from '@/features/auth/screens/LoginScreen';
import { useAuthStore } from '@/features/auth/store/auth.store';

export default function BrowseRoute() {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  if (!isAuthenticated) return <LoginScreen />;
  return <DiscoverScreen />;
}
