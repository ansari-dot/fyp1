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
    <div className="flex flex-col h-full bg-surface border-r border-border/80 relative overflow-hidden">
      <div className="h-18 px-5 flex items-center gap-3 shrink-0">
        <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-500 via-blue-500 to-emerald-400 text-white flex items-center justify-center shadow-sm">
          <RefreshCw size={17} />
        </div>
        <div className="leading-tight">
          <p className="text-base font-bold text-primary tracking-tight">ReWearX</p>
          <p className="text-[11px] text-muted-foreground font-medium">Swap · Share · Rewear</p>
        </div>
      </div>

      <nav aria-label="Admin sections" className="flex-1 overflow-y-auto px-3 py-2 space-y-3.5">
        {NAV_GROUPS.map((group) => (
          <div key={group.label}>
            <p className="px-3 mb-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground/70">{group.label}</p>
            <ul className="space-y-1">
              {group.items.map((item) => {
                const Icon = item.icon;
                const active = location === item.href;
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      onClick={onNavigate}
                      aria-current={active ? 'page' : undefined}
                      className={`flex items-center gap-3 h-10 px-3.5 rounded-xl text-sm transition-all ${
                        active
                          ? 'bg-gradient-to-r from-[#EEF0FF] to-[#F5F3FF] text-accent font-semibold shadow-[0_2px_10px_-3px_rgba(91,80,246,0.18)]'
                          : 'text-muted-foreground hover:bg-muted/70 hover:text-primary font-medium'
                      }`}
                    >
                      <Icon size={17} className="shrink-0" />
                      <span className="flex-1 truncate">{item.label}</span>
                      {item.href === '/reports' && pendingCount > 0 && (
                        <span
                          aria-label={`${pendingCount} pending reports`}
                          className="min-w-5 h-5 px-1.5 rounded-full bg-rose-500 text-white text-[11px] font-bold flex items-center justify-center tabular-nums shadow-xs"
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

      <div className="border-t border-border/70 p-3.5 shrink-0 bg-gradient-to-t from-[#F4F2FC] to-transparent">
        {user && (
          <div className="flex items-center gap-2.5 px-2 py-2">
            <div className="relative shrink-0">
              <img
                src={user.avatarUrl || FALLBACK_AVATAR}
                alt=""
                className="w-9 h-9 rounded-full object-cover bg-muted ring-2 ring-white shadow-xs"
              />
              <span className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-emerald-500 ring-2 ring-white" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-primary truncate">{user.name}</p>
              <p className="text-xs text-muted-foreground truncate">Administrator</p>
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
