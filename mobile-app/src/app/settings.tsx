import React from 'react';
import { RequireAuth } from '@/components/RequireAuth';
import { SettingsScreen } from '@/features/settings/screens/SettingsScreen';

export default function SettingsRoute() {
  return (
    <RequireAuth>
      <SettingsScreen />
    </RequireAuth>
  );
}
