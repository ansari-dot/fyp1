import { useState, useEffect } from 'react';
import { Eye, Shield, ShieldOff } from 'lucide-react';
import { AdminUser } from '../lib/mockData';
import StatusBadge from '../components/StatusBadge';
import Card from '../components/Card';
import Modal from '../components/Modal';
import { useToast } from '../components/Toast';
import {
  Button,
  EmptyState,
  EntityCell,
  IconButton,
  LoadingState,
  Pagination,
  SearchInput,
  SegmentedControl,
  Table,
  Td,
  Th,
  Toolbar,
  rowClass,
} from '../components/ui';
import { adminApi } from '../lib/api/admin';
import { adaptUser } from '../lib/api/types';
import type { Pagination as PaginationInfo } from '../lib/api/client';

type StatusFilter = 'all' | 'active' | 'blocked';

const PAGE_SIZE = 20;

export default function Users() {
  const { toast } = useToast();
  const [query, setQuery] = useState('');
  const [debounced, setDebounced] = useState('');
  const [status, setStatus] = useState<StatusFilter>('all');
  const [data, setData] = useState<AdminUser[]>([]);
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState<PaginationInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [pendingToggle, setPendingToggle] = useState<AdminUser | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => setDebounced(query.trim()), 400);
    return () => clearTimeout(t);
  }, [query]);

  const load = async () => {
    setLoading(true);
    try {
      const res = await adminApi.users({
        page,
        limit: PAGE_SIZE,
        search: debounced || undefined,
        status: status === 'all' ? undefined : status,
      });
      setData(res.items.map(adaptUser));
      setPagination(res.pagination);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to load users.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debounced, status, page]);

  const confirmToggle = async () => {
    if (!pendingToggle) return;
    const next = pendingToggle.status === 'active' ? 'blocked' : 'active';
    setSubmitting(true);
    try {
      await adminApi.setUserStatus(pendingToggle.id, next);
      toast(`${pendingToggle.name} ${next === 'blocked' ? 'blocked' : 'unblocked'}.`, 'success');
      setPendingToggle(null);
      load();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to update user.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const blocking = pendingToggle?.status === 'active';

  return (
    <div className="space-y-4">
      <Toolbar>
        <SearchInput
          label="Search users"
          value={query}
          onChange={(v) => {
            setQuery(v);
            setPage(1);
          }}
          placeholder="Search by name or email"
          className="w-full sm:max-w-xs"
        />
        <SegmentedControl<StatusFilter>
          label="Filter by status"
          value={status}
          onChange={(s) => {
            setStatus(s);
            setPage(1);
          }}
          options={[
            { value: 'all', label: 'All' },
            { value: 'active', label: 'Active' },
            { value: 'blocked', label: 'Blocked' },
          ]}
        />
      </Toolbar>

      <Card flush>
        {loading ? (
          <LoadingState label="Loading users…" />
        ) : data.length === 0 ? (
          <EmptyState title="No users found" description="Try a different search or status filter." />
        ) : (
          <Table minWidth={820}>
            <thead>
              <tr>
                <Th>User</Th>
                <Th>Role</Th>
                <Th>Status</Th>
                <Th>Joined</Th>
                <Th align="right">Listings</Th>
                <Th align="right">Actions</Th>
              </tr>
            </thead>
            <tbody>
              {data.map((u) => (
                <tr key={u.id} className={rowClass}>
                  <Td className="max-w-[320px]">
                    <EntityCell image={u.avatar} title={u.name} subtitle={u.email} />
                  </Td>
                  <Td>
                    <StatusBadge variant={u.role}>{u.role}</StatusBadge>
                  </Td>
                  <Td>
                    <StatusBadge variant={u.status}>{u.status}</StatusBadge>
                  </Td>
                  <Td className="text-muted-foreground whitespace-nowrap tabular-nums">{u.joined}</Td>
                  <Td align="right" className="tabular-nums">
                    {u.listings}
                  </Td>
                  <Td align="right">
                    <div className="inline-flex gap-1">
                      <IconButton label="View profile" onClick={() => toast(`Profile: ${u.name}`, 'info')}>
                        <Eye size={15} />
                      </IconButton>
                      <IconButton
                        label={u.status === 'active' ? 'Block user' : 'Unblock user'}
                        tone={u.status === 'active' ? 'danger' : 'success'}
                        onClick={() => setPendingToggle(u)}
                      >
                        {u.status === 'active' ? <ShieldOff size={15} /> : <Shield size={15} />}
                      </IconButton>
                    </div>
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
        {!loading && (
          <Pagination
            page={page}
            totalPages={pagination?.totalPages || 1}
            totalItems={pagination?.totalItems ?? data.length}
            pageSize={PAGE_SIZE}
            shown={data.length}
            onPage={setPage}
          />
        )}
      </Card>

      <Modal
        isOpen={!!pendingToggle}
        onClose={() => !submitting && setPendingToggle(null)}
        title={pendingToggle ? `${blocking ? 'Block' : 'Unblock'} ${pendingToggle.name}?` : ''}
        footer={
          <>
            <Button disabled={submitting} onClick={() => setPendingToggle(null)}>
              Cancel
            </Button>
            <Button variant={blocking ? 'danger' : 'success'} loading={submitting} onClick={confirmToggle}>
              {blocking ? 'Block user' : 'Unblock user'}
            </Button>
          </>
        }
      >
        <p className="text-sm text-muted-foreground">
          {blocking
            ? 'They will lose access to swaps, messaging and listings.'
            : 'Their account will be reactivated immediately.'}
        </p>
      </Modal>
    </div>
  );
}
