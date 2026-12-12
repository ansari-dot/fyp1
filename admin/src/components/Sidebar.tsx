import { Link, useLocation } from 'wouter';
import { LogOut, RefreshCw } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { usePendingReports } from '../contexts/PendingReportsContext';
import { NAV_GROUPS } from './nav';

const FALLBACK_AVATAR =
  'https://images.unsplash.com/photo-1438761681033-6461ffad8d80?auto=format&fit=crop&q=80&w=200';

interface SidebarProps {
  /** Called after a link is chosen, used to close the mobile drawer. */
  onNavigate?: () => void;
}

/** Navigation panel. Rendered fixed on desktop and inside a drawer on mobile. */
export default function Sidebar({ onNavigate }: SidebarProps) {
  const [location, setLocation] = useLocation();
  const { user, signOut } = useAuth();
  const pendingCount = usePendingReports();

  const handleSignOut = async () => {
    await signOut();
    setLocation('/login');
  };

  return (
    <div className="flex flex-col h-full bg-surface border-r border-border">
      <div className="h-16 px-5 flex items-center gap-2.5 border-b border-border shrink-0">
        <div className="w-8 h-8 rounded-lg bg-accent text-accent-foreground flex items-center justify-center">
          <RefreshCw size={15} />
        </div>
        <div className="leading-tight">
          <p className="text-sm font-semibold text-primary">ReWearX</p>
          <p className="text-xs text-muted-foreground">Admin console</p>
        </div>
      </div>

      <nav aria-label="Admin sections" className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
        {NAV_GROUPS.map((group) => (
          <div key={group.label}>
            <p className="px-3 mb-1.5 text-xs font-medium text-muted-foreground/80">{group.label}</p>
            <ul className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                const active = location === item.href;
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      onClick={onNavigate}
                      aria-current={active ? 'page' : undefined}
                      className={`flex items-center gap-2.5 h-9 px-3 rounded-lg text-sm transition-colors ${
                        active
                          ? 'bg-accent-soft text-accent font-medium'
                          : 'text-muted-foreground hover:bg-muted hover:text-primary'
                      }`}
                    >
                      <Icon size={16} className="shrink-0" />
                      <span className="flex-1 truncate">{item.label}</span>
                      {item.href === '/reports' && pendingCount > 0 && (
                        <span
                          aria-label={`${pendingCount} pending reports`}
                          className="min-w-5 h-5 px-1.5 rounded-full bg-red-600 text-white text-xs font-medium flex items-center justify-center tabular-nums"
                        >
                          {pendingCount}
                        </span>
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      <div className="border-t border-border p-3 shrink-0">
        {user && (
          <div className="flex items-center gap-2.5 px-2 py-2">
            <img
              src={user.avatarUrl || FALLBACK_AVATAR}
              alt=""
              className="w-8 h-8 rounded-full object-cover bg-muted"
            />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-primary truncate">{user.name}</p>
              <p className="text-xs text-muted-foreground truncate">{user.email}</p>
            </div>
          </div>
        )}
        <button
          type="button"
          onClick={handleSignOut}
          className="mt-1 w-full flex items-center gap-2.5 h-9 px-3 rounded-lg text-sm text-muted-foreground hover:bg-muted hover:text-primary cursor-pointer"
        >
          <LogOut size={16} />
          Sign out
        </button>
      </div>
    </div>
  );
}
