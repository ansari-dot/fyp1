import React from 'react';
import { RequireAuth } from '@/components/RequireAuth';
import { NotificationsScreen } from '@/features/notifications/screens/NotificationsScreen';

export default function NotificationsRoute() {
  return (
    <RequireAuth>
      <NotificationsScreen />
    </RequireAuth>
  );
}
