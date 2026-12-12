import { useCallback, useEffect, useMemo, useState } from 'react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip } from 'recharts';
import { Download, Info } from 'lucide-react';
import Card from '../components/Card';
import { useToast } from '../components/Toast';
import {
  Button,
  EmptyState,
  EntityCell,
  ErrorState,
  LoadingState,
  StatCard,
  Table,
  Td,
  Th,
  Toolbar,
  rowClass,
} from '../components/ui';
import { adminApi } from '../lib/api/admin';
import { adaptUser } from '../lib/api/types';
import type { ApiStats } from '../lib/api/types';
import type { AdminUser } from '../lib/mockData';

const ACCENT = '#2e4d3a';
const GRID = '#e7e5e1';
const AXIS = '#6b6560';

const fmt = (n: number | null | undefined) => (n ?? 0).toLocaleString();
const label = (s: string) => s.charAt(0).toUpperCase() + s.slice(1).replace(/_/g, ' ');

/** Horizontal bar with value, used for the funnel and category shares. */
function ShareBar({ name, value, total }: { name: string; value: number; total: number }) {
  const pct = total > 0 ? Math.round((value / total) * 100) : 0;
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3 mb-1.5">
        <span className="text-sm text-primary truncate">{name}</span>
        <span className="text-sm text-muted-foreground tabular-nums shrink-0">
          {fmt(value)} <span className="text-xs">· {pct}%</span>
        </span>
      </div>
      <div className="h-2 rounded-full bg-muted overflow-hidden">
        <div className="h-full rounded-full bg-accent" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

export default function Analytics() {
  const { toast } = useToast();
  const [stats, setStats] = useState<ApiStats | null>(null);
  const [newestUsers, setNewestUsers] = useState<AdminUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    Promise.all([adminApi.stats(), adminApi.users({ limit: 5 })])
      .then(([s, u]) => {
        if (cancelled) return;
        setStats(s);
        setNewestUsers(u.items.map(adaptUser));
      })
      .catch((err) => {
        if (cancelled) return;
        const msg = err instanceof Error ? err.message : 'Failed to load analytics.';
        setError(msg);
        toast(msg, 'error');
      })
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [toast]);

  useEffect(() => load(), [load]);

  const swapFunnel = useMemo(() => {
    if (!stats) return [] as { stage: string; value: number }[];
    const accepted = stats.swaps.byStatus['accepted'] || 0;
    const completed = stats.swaps.completed || 0;
    return [
      { stage: 'Requests sent', value: stats.swaps.total },
      { stage: 'Accepted', value: accepted + completed },
      { stage: 'Completed', value: completed },
    ];
  }, [stats]);

  const swapsByStatus = useMemo(
    () =>
      stats
        ? Object.entries(stats.swaps.byStatus)
            .map(([status, count]) => ({ status: label(status), count }))
            .sort((a, b) => b.count - a.count)
        : [],
    [stats]
  );

  const categoryBreakdown = useMemo(
    () =>
      stats
        ? stats.items.byCategory
            .map((c) => ({ name: c.categoryName, value: c.count }))
            .sort((a, b) => b.value - a.value)
        : [],
    [stats]
  );
  const categoryTotal = categoryBreakdown.reduce((sum, c) => sum + c.value, 0);

  /** Exports the current platform metrics returned by /admin/stats. */
  const exportCsv = () => {
    if (!stats) return;
    const rows: [string, string | number][] = [
      ['users_total', stats.users.total],
      ['users_active', stats.users.active],
      ['users_blocked', stats.users.blocked],
      ['users_new_this_week', stats.users.newThisWeek],
      ['listings_total', stats.items.total],
      ['listings_available', stats.items.available],
      ['swaps_total', stats.swaps.total],
      ['swaps_completed', stats.swaps.completed],
      ['swaps_pending', stats.swaps.pending],
      ...Object.entries(stats.swaps.byStatus).map(([k, v]) => [`swaps_status_${k}`, v] as [string, number]),
      ...stats.items.byCategory.map((c) => [`listings_category_${c.categoryName}`, c.count] as [string, number]),
      ['messages_total', stats.messages.total],
      ['reports_pending', stats.reports.pending],
      ['reviews_avg_rating', stats.reviews.avgRating ?? ''],
    ];
    const escape = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
    const csv = ['metric,value', ...rows.map(([k, v]) => `${escape(k)},${escape(v)}`)].join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `rewearx-stats-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast('CSV export started.', 'success');
  };

  if (loading && !stats) return <LoadingState label="Loading analytics…" />;
  if (error && !stats) {
    return (
      <Card>
        <ErrorState message={error} onRetry={load} />
      </Card>
    );
  }
  if (!stats) return null;

  return (
    <div className="space-y-6">
      <Toolbar
        actions={
          <Button variant="primary" icon={<Download size={15} />} onClick={exportCsv}>
            Export CSV
          </Button>
        }
      >
        <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
          <Info size={14} className="shrink-0" />
          Current totals from the platform database. Historical trends are not recorded yet.
        </p>
      </Toolbar>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard
          label="Users"
          value={fmt(stats.users.total)}
          hint={`${fmt(stats.users.active)} active · ${fmt(stats.users.blocked)} blocked`}
        />
        <StatCard label="New users this week" value={fmt(stats.users.newThisWeek)} hint="Last 7 days" />
        <StatCard
          label="Listings"
          value={fmt(stats.items.total)}
          hint={`${fmt(stats.items.available)} currently available`}
        />
        <StatCard
          label="Average review rating"
          value={stats.reviews.avgRating != null ? Number(stats.reviews.avgRating).toFixed(1) : '—'}
          hint={`${fmt(stats.messages.total)} messages sent`}
        />
      </div>

      <div className="grid xl:grid-cols-2 gap-6">
        <Card title="Swap funnel" description="Share of all swap requests reaching each stage">
          {swapFunnel[0]?.value ? (
            <div className="space-y-4">
              {swapFunnel.map((s) => (
                <ShareBar key={s.stage} name={s.stage} value={s.value} total={swapFunnel[0].value} />
              ))}
            </div>
          ) : (
            <EmptyState title="No swap data yet" />
          )}
        </Card>

        <Card title="Swaps by status">
          {swapsByStatus.length === 0 ? (
            <EmptyState title="No swap data yet" />
          ) : (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={swapsByStatus} margin={{ top: 4, right: 8, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={GRID} vertical={false} />
                  <XAxis dataKey="status" tick={{ fontSize: 12, fill: AXIS }} axisLine={{ stroke: GRID }} tickLine={false} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: AXIS }} axisLine={false} tickLine={false} />
                  <Tooltip
                    cursor={{ fill: '#f1efeb' }}
                    contentStyle={{ background: '#fff', border: `1px solid ${GRID}`, borderRadius: 8, fontSize: 12 }}
                  />
                  <Bar dataKey="count" name="Swaps" fill={ACCENT} radius={[4, 4, 0, 0]} maxBarSize={48} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>
      </div>

      <div className="grid xl:grid-cols-2 gap-6">
        <Card title="Listings by category" description={`${fmt(categoryTotal)} listings across ${categoryBreakdown.length} categories`}>
          {categoryBreakdown.length === 0 ? (
            <EmptyState title="No listing data yet" />
          ) : (
            <div className="space-y-3.5 max-h-80 overflow-y-auto pr-1">
              {categoryBreakdown.map((c) => (
                <ShareBar key={c.name} name={c.name} value={c.value} total={categoryTotal} />
              ))}
            </div>
          )}
        </Card>

        <Card title="Newest users" flush>
          {newestUsers.length === 0 ? (
            <EmptyState title="No users yet" />
          ) : (
            <Table minWidth={480}>
              <thead>
                <tr>
                  <Th>User</Th>
                  <Th align="right">Listings</Th>
                  <Th align="right">Swaps</Th>
                  <Th>Joined</Th>
                </tr>
              </thead>
              <tbody>
                {newestUsers.map((u) => (
                  <tr key={u.id} className={rowClass}>
                    <Td className="max-w-[240px]">
                      <EntityCell image={u.avatar} title={u.name} subtitle={u.email} />
                    </Td>
                    <Td align="right" className="tabular-nums">
                      {u.listings}
                    </Td>
                    <Td align="right" className="tabular-nums">
                      {u.swaps}
                    </Td>
                    <Td className="text-muted-foreground whitespace-nowrap tabular-nums">{u.joined}</Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
        </Card>
      </div>
    </div>
  );
}
