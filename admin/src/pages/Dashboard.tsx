import { Link } from 'wouter';
import { useEffect, useState, type ReactNode } from 'react';
import {
  Users as UsersIcon,
  Shirt,
  Repeat,
  Flag,
  ArrowRight,
  FileText,
  Box,
  MoreHorizontal,
} from 'lucide-react';
import Card from '../components/Card';
import StatusBadge from '../components/StatusBadge';
import { useToast } from '../components/Toast';
import {
  Button,
  EmptyState,
  EntityCell,
  ErrorState,
  LoadingState,
  Table,
  Td,
  Th,
  rowClass,
} from '../components/ui';
import { adminApi } from '../lib/api/admin';
import { adaptReport, adaptItem, adaptUser } from '../lib/api/types';
import type { ApiStats } from '../lib/api/types';
import type { AdminReport, AdminUser, AdminItem } from '../lib/mockData';

const fmt = (n: number | null | undefined) => (n ?? 0).toLocaleString();

function ViewAll({ href, label = 'View all' }: { href: string; label?: string }) {
  return (
    <Link
      href={href}
      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-accent-soft text-accent text-xs font-semibold hover:bg-accent hover:text-white transition-colors"
    >
      {label} <ArrowRight size={13} />
    </Link>
  );
}

interface KpiCardProps {
  label: string;
  value: string;
  hint?: string;
  icon: ReactNode;
  iconBg: string;
  waveColor: string;
  href?: string;
  loading?: boolean;
}

function KpiCard({ label, value, hint, icon, iconBg, waveColor, href, loading }: KpiCardProps) {
  const inner = (
    <div className="relative overflow-hidden rounded-2xl bg-surface border border-border/80 p-4 shadow-[0_2px_14px_-4px_rgba(91,80,246,0.07)] hover:shadow-[0_6px_20px_-4px_rgba(91,80,246,0.12)] transition-shadow h-full">
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute -right-4 -bottom-4 w-24 h-20 rounded-full opacity-35 blur-lg ${waveColor}`}
      />
      <div className="relative flex items-start gap-3">
        <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${iconBg}`}>
          {icon}
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-medium text-muted-foreground truncate">{label}</p>
          {loading ? (
            <div className="h-7 w-14 rounded-md bg-muted animate-pulse mt-1" />
          ) : (
            <p className="text-2xl font-bold text-primary tabular-nums tracking-tight mt-0.5">{value}</p>
          )}
          {hint && <p className="text-[11px] text-muted-foreground mt-1 truncate">{hint}</p>}
        </div>
      </div>
    </div>
  );

  return href ? (
    <Link href={href} className="block">
      {inner}
    </Link>
  ) : (
    inner
  );
}

export default function Dashboard() {
  const { toast } = useToast();

  const [stats, setStats] = useState<ApiStats | null>(null);
  const [recentReports, setRecentReports] = useState<AdminReport[]>([]);
  const [recentUsers, setRecentUsers] = useState<AdminUser[]>([]);
  const [recentItems, setRecentItems] = useState<AdminItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = async () => {
    setLoading(true);
    setError(null);
    try {
      const [s, r, u, i] = await Promise.all([
        adminApi.stats(),
        adminApi.reports({ limit: 5 }),
        adminApi.users({ limit: 5 }),
        adminApi.items({ limit: 4, available: true }),
      ]);
      setStats(s);
      setRecentReports(r.items.map(adaptReport));
      setRecentUsers(u.items.map(adaptUser));
      setRecentItems(i.items.map(adaptItem));
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to load dashboard.';
      setError(msg);
      toast(msg, 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const resolveReport = async (id: string) => {
    try {
      await adminApi.updateReport(id, { status: 'resolved' });
      toast('Report resolved.', 'success');
      refresh();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to resolve report.', 'error');
    }
  };

  const toggleUser = async (u: AdminUser) => {
    const next = u.status === 'active' ? 'blocked' : 'active';
    try {
      await adminApi.setUserStatus(u.id, next);
      toast(`${next === 'blocked' ? 'Blocked' : 'Unblocked'} ${u.name}.`, 'success');
      refresh();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to update user.', 'error');
    }
  };

  if (error && !stats) {
    return (
      <Card>
        <ErrorState message={error} onRetry={refresh} />
      </Card>
    );
  }

  return (
    <div className="space-y-5">
      {/* Key metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard
          label="Total Users"
          value={fmt(stats?.users.total)}
          hint={stats ? `+${fmt(stats.users.newThisWeek)} this week` : undefined}
          icon={<UsersIcon size={20} />}
          iconBg="bg-blue-50 text-blue-600"
          waveColor="bg-blue-200"
          href="/users"
          loading={loading && !stats}
        />
        <KpiCard
          label="Available Listings"
          value={fmt(stats?.items.available)}
          hint={stats ? `${fmt(stats.items.total)} listings in total` : undefined}
          icon={<Shirt size={20} />}
          iconBg="bg-emerald-50 text-emerald-600"
          waveColor="bg-emerald-200"
          loading={loading && !stats}
        />
        <KpiCard
          label="Completed Swaps"
          value={fmt(stats?.swaps.completed)}
          hint={stats ? `${fmt(stats.swaps.pending)} pending · ${fmt(stats.swaps.total)} total` : undefined}
          icon={<Repeat size={20} />}
          iconBg="bg-indigo-50 text-indigo-600"
          waveColor="bg-indigo-200"
          href="/analytics"
          loading={loading && !stats}
        />
        <KpiCard
          label="Pending Reports"
          value={fmt(stats?.reports.pending)}
          hint="Awaiting moderation"
          icon={<Flag size={20} />}
          iconBg="bg-amber-50 text-amber-600"
          waveColor="bg-amber-200"
          href="/reports"
          loading={loading && !stats}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Recent reports */}
        <Card title="Recent reports" action={<ViewAll href="/reports" />} flush>
          {loading && recentReports.length === 0 ? (
            <LoadingState />
          ) : recentReports.length === 0 ? (
            <EmptyState title="No reports yet" description="New reports from users will appear here." />
          ) : (
            <Table minWidth={520}>
              <thead>
                <tr>
                  <Th>Reported</Th>
                  <Th>Reason</Th>
                  <Th>Status</Th>
                  <Th align="right">
                    <span className="sr-only">Actions</span>
                  </Th>
                </tr>
              </thead>
              <tbody>
                {recentReports.map((r) => (
                  <tr key={r.id} className={rowClass}>
                    <Td className="max-w-[220px]">
                      <EntityCell
                        image={r.reported.image}
                        title={r.reported.name}
                        subtitle={`by ${r.reporter.name}`}
                        rounded={r.reported.type === 'user' ? 'full' : 'md'}
                      />
                    </Td>
                    <Td className="text-muted-foreground">{r.reason}</Td>
                    <Td>
                      <StatusBadge variant={r.status}>{r.status}</StatusBadge>
                    </Td>
                    <Td align="right">
                      {r.status === 'pending' && (
                        <Button size="sm" variant="primary" onClick={() => resolveReport(r.id)}>
                          Resolve
                        </Button>
                      )}
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
        </Card>

        {/* Recent users */}
        <Card title="Newest users" action={<ViewAll href="/users" />} flush>
          {loading && recentUsers.length === 0 ? (
            <LoadingState />
          ) : recentUsers.length === 0 ? (
            <EmptyState title="No users yet" />
          ) : (
            <Table minWidth={520}>
              <thead>
                <tr>
                  <Th>User</Th>
                  <Th>Joined</Th>
                  <Th>Status</Th>
                  <Th align="right">
                    <span className="sr-only">Actions</span>
                  </Th>
                </tr>
              </thead>
              <tbody>
                {recentUsers.map((u) => (
                  <tr key={u.id} className={rowClass}>
                    <Td className="max-w-[240px]">
                      <EntityCell image={u.avatar} title={u.name} subtitle={u.email} />
                    </Td>
                    <Td className="text-muted-foreground whitespace-nowrap">{u.joined}</Td>
                    <Td>
                      <StatusBadge variant={u.status}>{u.status}</StatusBadge>
                    </Td>
                    <Td align="right">
                      <Button
                        size="sm"
                        variant="secondary"
                        className={u.status === 'active' ? 'text-red-600' : 'text-emerald-700'}
                        onClick={() => toggleUser(u)}
                      >
                        {u.status === 'active' ? 'Block' : 'Unblock'}
                      </Button>
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
        </Card>
      </div>

      {/* Latest listings */}
      <Card
        title="Latest available listings"
        action={<ViewAll href="/categories" label="View all listings" />}
        flush
      >
        {loading && recentItems.length === 0 ? (
          <LoadingState />
        ) : recentItems.length === 0 ? (
          <EmptyState title="No listings yet" />
        ) : (
          <Table minWidth={560}>
            <thead>
              <tr>
                <Th>Listing</Th>
                <Th>Owner</Th>
                <Th>Category</Th>
                <Th>Listed</Th>
                <Th align="right">
                  <span className="sr-only">Actions</span>
                </Th>
              </tr>
            </thead>
            <tbody>
              {recentItems.map((it) => (
                <tr key={it.id} className={rowClass}>
                  <Td className="max-w-[280px]">
                    <EntityCell image={it.image} title={it.title} rounded="md" />
                  </Td>
                  <Td className="text-muted-foreground">{it.user}</Td>
                  <Td>
                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-50 text-emerald-700">
                      {it.category}
                    </span>
                  </Td>
                  <Td className="text-muted-foreground whitespace-nowrap">{it.createdAt}</Td>
                  <Td align="right">
                    <Link
                      href="/categories"
                      aria-label={`View ${it.title}`}
                      className="inline-flex items-center justify-center w-8 h-8 rounded-lg text-muted-foreground hover:bg-muted hover:text-primary"
                    >
                      <MoreHorizontal size={16} />
                    </Link>
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
    </div>
  );
}
