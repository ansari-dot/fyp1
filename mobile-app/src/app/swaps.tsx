import React from 'react';
import { SellSwapScreen } from '@/features/sell-swap/screens/SellSwapScreen';
import { LoginScreen } from '@/features/auth/screens/LoginScreen';
import { useAuthStore } from '@/features/auth/store/auth.store';

export default function SwapsRoute() {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  if (!isAuthenticated) return <LoginScreen />;
  return <SellSwapScreen />;
}
