import { useState, useEffect } from 'react';
import { ShieldCheck, ShieldOff, Eye } from 'lucide-react';
import Card from '../components/Card';
import StatusBadge from '../components/StatusBadge';
import { ExpandableText } from '../components/ExpandableText';
import { AdminReport } from '../lib/mockData';
import { useToast } from '../components/Toast';
import {
  Badge,
  Button,
  EmptyState,
  EntityCell,
  LoadingState,
  SegmentedControl,
  Table,
  Td,
  Th,
  Toolbar,
  rowClass,
} from '../components/ui';
import { adminApi } from '../lib/api/admin';
import { adaptReport } from '../lib/api/types';

type Filter = 'all' | 'pending' | 'reviewed' | 'resolved';

export default function Reports() {
  const { toast } = useToast();
  const [data, setData] = useState<AdminReport[]>([]);
  const [filter, setFilter] = useState<Filter>('all');
  const [counts, setCounts] = useState({ all: 0, pending: 0, reviewed: 0, resolved: 0 });
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const [all, pending, reviewed, resolved] = await Promise.all([
        adminApi.reports({ limit: 100 }),
        adminApi.reports({ limit: 100, status: 'pending' }),
        adminApi.reports({ limit: 100, status: 'reviewed' }),
        adminApi.reports({ limit: 100, status: 'resolved' }),
      ]);
      setCounts({
        all: all.pagination.totalItems,
        pending: pending.pagination.totalItems,
        reviewed: reviewed.pagination.totalItems,
        resolved: resolved.pagination.totalItems,
      });
      const source =
        filter === 'all' ? all : filter === 'pending' ? pending : filter === 'reviewed' ? reviewed : resolved;
      setData(source.items.map(adaptReport));
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to load reports.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filter]);

  const update = async (id: string, next: AdminReport['status']) => {
    try {
      await adminApi.updateReport(id, { status: next });
      toast(next === 'resolved' ? 'Report resolved.' : `Marked as ${next}.`, 'success');
      load();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to update report.', 'error');
    }
  };

  const blockReportedUser = async (r: AdminReport) => {
    if (r.reported.type !== 'user') return;
    try {
      await adminApi.setUserStatus(r.reported.id, 'blocked');
      await adminApi.updateReport(r.id, { status: 'resolved' });
      toast(`Resolved + blocked ${r.reported.name}.`, 'success');
      load();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to resolve + block.', 'error');
    }
  };

  return (
    <div className="space-y-4">
      <Toolbar>
        <SegmentedControl<Filter>
          label="Filter reports by status"
          value={filter}
          onChange={setFilter}
          options={[
            { value: 'all', label: 'All', count: counts.all },
            { value: 'pending', label: 'Pending', count: counts.pending },
            { value: 'reviewed', label: 'Reviewed', count: counts.reviewed },
            { value: 'resolved', label: 'Resolved', count: counts.resolved },
          ]}
        />
      </Toolbar>

      <Card flush>
        {loading ? (
          <LoadingState label="Loading reports…" />
        ) : data.length === 0 ? (
          <EmptyState title="No reports in this category" description="Reports submitted by users will appear here." />
        ) : (
          <Table minWidth={980}>
            <thead>
              <tr>
                <Th>Reported</Th>
                <Th>Reason</Th>
                <Th className="w-[32%]">Details</Th>
                <Th>Reporter</Th>
                <Th>Status</Th>
                <Th align="right">Actions</Th>
              </tr>
            </thead>
            <tbody>
              {data.map((r) => (
                <tr key={r.id} className={`${rowClass} align-top`}>
                  <Td className="max-w-[220px]">
                    <EntityCell
                      image={r.reported.image}
                      title={r.reported.name}
                      subtitle={r.reported.type === 'user' ? 'User' : 'Listing'}
                      rounded={r.reported.type === 'user' ? 'full' : 'md'}
                    />
                  </Td>
                  <Td>
                    <Badge tone="neutral">{r.reason}</Badge>
                  </Td>
                  <Td className="text-muted-foreground">
                    {r.description ? (
                      <ExpandableText text={r.description} previewLines={2} className="text-sm text-primary/80" />
                    ) : (
                      <span className="italic">No details provided</span>
                    )}
                  </Td>
                  <Td>
                    <p className="font-medium text-primary whitespace-nowrap">{r.reporter.name}</p>
                    <p className="text-xs text-muted-foreground tabular-nums">{r.createdAt}</p>
                  </Td>
                  <Td>
                    <StatusBadge variant={r.status}>{r.status}</StatusBadge>
                  </Td>
                  <Td align="right">
                    <div className="inline-flex flex-wrap justify-end gap-1.5">
                      {r.status === 'pending' && (
                        <Button size="sm" icon={<Eye size={13} />} onClick={() => update(r.id, 'reviewed')}>
                          Mark reviewed
                        </Button>
                      )}
                      {r.status !== 'resolved' && (
                        <Button
                          size="sm"
                          variant="primary"
                          icon={<ShieldCheck size={13} />}
                          onClick={() => update(r.id, 'resolved')}
                        >
                          Resolve
                        </Button>
                      )}
                      {r.reported.type === 'user' && r.status !== 'resolved' && (
                        <Button
                          size="sm"
                          variant="danger"
                          icon={<ShieldOff size={13} />}
                          onClick={() => blockReportedUser(r)}
                        >
                          Resolve + block
                        </Button>
                      )}
                    </div>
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
