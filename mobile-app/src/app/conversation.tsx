import React from 'react';
import { RequireAuth } from '@/components/RequireAuth';
import { ChatScreen } from '@/features/messaging/screens/ChatScreen';

export default function ConversationRoute() {
  return (
    <RequireAuth>
      <ChatScreen />
    </RequireAuth>
  );
}
