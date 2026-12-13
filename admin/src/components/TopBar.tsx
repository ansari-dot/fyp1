import { Bell, Menu } from 'lucide-react';
import { Link, useLocation } from 'wouter';
import { useAuth } from '../contexts/AuthContext';
import { usePendingReports } from '../contexts/PendingReportsContext';
import { findNavItem } from './nav';

const FALLBACK_AVATAR =
  'https://images.unsplash.com/photo-1438761681033-6461ffad8d80?auto=format&fit=crop&q=80&w=200';

interface TopBarProps {
  onOpenMenu: () => void;
}

export default function TopBar({ onOpenMenu }: TopBarProps) {
  const [location] = useLocation();
  const { user } = useAuth();
  const pending = usePendingReports();
  const page = findNavItem(location);

  return (
    <header className="sticky top-0 z-30 h-18 bg-background/85 backdrop-blur-md px-4 sm:px-6 lg:px-8 flex items-center gap-3">
      <button
        type="button"
        onClick={onOpenMenu}
        className="lg:hidden w-9 h-9 -ml-1 rounded-xl flex items-center justify-center text-primary hover:bg-surface shadow-xs cursor-pointer"
        aria-label="Open navigation menu"
      >
        <Menu size={18} />
      </button>

      <div className="flex-1 min-w-0">
        <h1 className="text-xl sm:text-2xl font-bold text-primary leading-tight truncate">{page?.label ?? 'Admin'}</h1>
        {page && <p className="hidden sm:block text-xs sm:text-sm text-muted-foreground truncate mt-0.5">{page.description}</p>}
      </div>

      <div className="flex items-center gap-3">
        <Link
          href="/reports"
          aria-label={pending > 0 ? `Notifications: ${pending} pending reports` : 'Notifications'}
          className="relative w-10 h-10 rounded-full bg-surface border border-border/80 shadow-xs flex items-center justify-center text-muted-foreground hover:text-primary transition-colors"
        >
          <Bell size={18} />
          {pending > 0 && (
            <span className="absolute -top-0.5 -right-0.5 min-w-4.5 h-4.5 px-1 rounded-full bg-rose-500 text-white text-[10px] font-bold flex items-center justify-center tabular-nums ring-2 ring-background">
              {pending}
            </span>
          )}
        </Link>

        {user && (
          <Link href="/users" className="hidden sm:flex items-center gap-2 pl-1">
            <img
              src={user.avatarUrl || FALLBACK_AVATAR}
              alt={user.name}
              className="w-9 h-9 rounded-full object-cover ring-2 ring-white shadow-sm"
            />
          </Link>
        )}
      </div>
    </header>
  );
}
