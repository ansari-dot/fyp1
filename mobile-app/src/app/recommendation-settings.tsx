import React from 'react';
import { RequireAuth } from '@/components/RequireAuth';
import { RecommendationSettingsScreen } from '@/features/settings/screens/RecommendationSettingsScreen';

export default function RecommendationSettingsRoute() {
  return (
    <RequireAuth>
      <RecommendationSettingsScreen />
    </RequireAuth>
  );
}
