import React from 'react';
import { RequireAuth } from '@/components/RequireAuth';
import { PrivacySecurityScreen } from '@/features/privacy-security/screens/PrivacySecurityScreen';

export default function PrivacyRoute() {
  return (
    <RequireAuth>
      <PrivacySecurityScreen />
    </RequireAuth>
  );
}
