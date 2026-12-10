import React from 'react';
import { RequireAuth } from '@/components/RequireAuth';
import { SwapsScreen } from '@/features/swaps/screens/SwapsScreen';

export default function MySwapsRoute() {
  return (
    <RequireAuth>
      <SwapsScreen />
    </RequireAuth>
  );
}
