import React from 'react';
import { ProfileScreen } from '@/features/profile/screens/ProfileScreen';
import { LoginScreen } from '@/features/auth/screens/LoginScreen';
import { useAuthStore } from '@/features/auth/store/auth.store';

export default function ProfileRoute() {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  if (!isAuthenticated) return <LoginScreen />;
  return <ProfileScreen />;
}
