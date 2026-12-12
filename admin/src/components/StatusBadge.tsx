import { ReactNode } from 'react';
import { Badge, type BadgeTone } from './ui';

const TONES = {
  active: 'success',
  blocked: 'danger',
  pending: 'warning',
  reviewed: 'info',
  resolved: 'success',
  admin: 'accent',
  user: 'neutral',
} as const satisfies Record<string, BadgeTone>;

interface StatusBadgeProps {
  children: ReactNode;
  variant: keyof typeof TONES;
  className?: string;
}

export default function StatusBadge({ children, variant }: StatusBadgeProps) {
  return <Badge tone={TONES[variant]}>{children}</Badge>;
}
