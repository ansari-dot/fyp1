import { Bell, Menu } from 'lucide-react';
import { Link, useLocation } from 'wouter';
import { usePendingReports } from '../contexts/PendingReportsContext';
import { findNavItem } from './nav';

interface TopBarProps {
  onOpenMenu: () => void;
}

export default function TopBar({ onOpenMenu }: TopBarProps) {
  const [location] = useLocation();
  const pending = usePendingReports();
  const page = findNavItem(location);

  return (
    <header className="sticky top-0 z-30 h-16 bg-surface/95 backdrop-blur border-b border-border px-4 sm:px-6 lg:px-8 flex items-center gap-3">
      <button
        type="button"
        onClick={onOpenMenu}
        className="lg:hidden w-9 h-9 -ml-1 rounded-lg flex items-center justify-center text-primary hover:bg-muted cursor-pointer"
        aria-label="Open navigation menu"
      >
        <Menu size={18} />
      </button>

      <div className="flex-1 min-w-0">
        <h1 className="text-lg font-semibold text-primary leading-tight truncate">{page?.label ?? 'Admin'}</h1>
        {page && <p className="hidden sm:block text-sm text-muted-foreground truncate">{page.description}</p>}
      </div>

      <Link
        href="/reports"
        aria-label={pending > 0 ? `Notifications: ${pending} pending reports` : 'Notifications'}
        className="relative w-9 h-9 rounded-lg flex items-center justify-center text-muted-foreground hover:bg-muted hover:text-primary"
      >
        <Bell size={18} />
        {pending > 0 && (
          <span className="absolute top-1 right-1 min-w-4 h-4 px-1 rounded-full bg-red-600 text-white text-[10px] font-medium flex items-center justify-center tabular-nums">
            {pending}
          </span>
        )}
      </Link>
    </header>
  );
}
