import React from 'react';
import { RequireAuth } from '@/components/RequireAuth';
import { ItemDetailScreen } from '@/features/item-detail/screens/ItemDetailScreen';

export default function ItemDetailRoute() {
  return (
    <RequireAuth>
      <ItemDetailScreen />
    </RequireAuth>
  );
}
