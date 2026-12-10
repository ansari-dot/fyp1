import React from 'react';
import { RequireAuth } from '@/components/RequireAuth';
import { ListingsScreen } from '@/features/listings/screens/ListingsScreen';

export default function ListingsRoute() {
  return (
    <RequireAuth>
      <ListingsScreen />
    </RequireAuth>
  );
}
