import React from 'react';
import { RequireAuth } from '@/components/RequireAuth';
import { HelpSupportScreen } from '@/features/help-support/screens/HelpSupportScreen';

export default function HelpRoute() {
  return (
    <RequireAuth>
      <HelpSupportScreen />
    </RequireAuth>
  );
}
