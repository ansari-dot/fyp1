import React from 'react';
import { RequireAuth } from '@/components/RequireAuth';
import { ProfileDetailScreen } from '@/features/profile-detail/screens/ProfileDetailScreen';

export default function ProfileDetailRoute() {
  return (
    <RequireAuth>
      <ProfileDetailScreen />
    </RequireAuth>
  );
}
