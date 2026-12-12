import { Link } from 'wouter';
import { useEffect, useState } from 'react';
import { Users as UsersIcon, Package, Repeat, ShieldAlert, ArrowRight } from 'lucide-react';
import Card from '../components/Card';
import StatusBadge from '../components/StatusBadge';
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
  rowClass,
} from '../components/ui';
import { adminApi } from '../lib/api/admin';
import { adaptReport, adaptItem, adaptUser } from '../lib/api/types';
import type { ApiStats } from '../lib/api/types';
import type { AdminReport, AdminUser, AdminItem } from '../lib/mockData';

const fmt = (n: number | null | undefined) => (n ?? 0).toLocaleString();

function ViewAll({ href }: { href: string }) {
  return (
    <Link href={href} className="inline-flex items-center gap-1 text-sm font-medium text-accent hover:underline">
      View all <ArrowRight size={14} />
    </Link>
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
    <div className="space-y-6">
      {/* Key metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard
          label="Total users"
          value={fmt(stats?.users.total)}
          hint={stats ? `+${fmt(stats.users.newThisWeek)} this week` : undefined}
          icon={<UsersIcon size={16} />}
          href="/users"
          loading={loading && !stats}
        />
        <StatCard
          label="Available listings"
          value={fmt(stats?.items.available)}
          hint={stats ? `${fmt(stats.items.total)} listings in total` : undefined}
          icon={<Package size={16} />}
          loading={loading && !stats}
        />
        <StatCard
          label="Completed swaps"
          value={fmt(stats?.swaps.completed)}
          hint={stats ? `${fmt(stats.swaps.pending)} pending · ${fmt(stats.swaps.total)} total` : undefined}
          icon={<Repeat size={16} />}
          href="/analytics"
          loading={loading && !stats}
        />
        <StatCard
          label="Pending reports"
          value={fmt(stats?.reports.pending)}
          hint="Awaiting moderation"
          icon={<ShieldAlert size={16} />}
          href="/reports"
          loading={loading && !stats}
        />
      </div>

      <div className="grid xl:grid-cols-2 gap-6">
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
      <Card title="Latest available listings" flush>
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
              </tr>
            </thead>
            <tbody>
              {recentItems.map((it) => (
                <tr key={it.id} className={rowClass}>
                  <Td className="max-w-[280px]">
                    <EntityCell image={it.image} title={it.title} rounded="md" />
                  </Td>
                  <Td className="text-muted-foreground">{it.user}</Td>
                  <Td className="text-muted-foreground">{it.category}</Td>
                  <Td className="text-muted-foreground whitespace-nowrap">{it.createdAt}</Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
    </div>
  );
}
