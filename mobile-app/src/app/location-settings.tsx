import React from 'react';
import { RequireAuth } from '@/components/RequireAuth';
import { LocationSettingsScreen } from '@/features/settings/screens/LocationSettingsScreen';

export default function LocationSettingsRoute() {
  return (
    <RequireAuth>
      <LocationSettingsScreen />
    </RequireAuth>
  );
}
