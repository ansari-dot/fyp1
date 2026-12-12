import { useState, useEffect } from 'react';
import { AlertTriangle, CheckCircle2, XCircle, Scale, FileImage } from 'lucide-react';
import { adminApi } from '../lib/api';
import { ExpandableText } from '../components/ExpandableText';
import Card from '../components/Card';
import Modal from '../components/Modal';
import { useToast } from '../components/Toast';
import {
  Badge,
  Button,
  EmptyState,
  LoadingState,
  SegmentedControl,
  Table,
  Td,
  Th,
  Toolbar,
  inputClass,
  rowClass,
  textareaClass,
  type BadgeTone,
} from '../components/ui';

interface DisputeItem {
  id: number;
  swapRequestId: number;
  reason: string;
  description: string;
  status: string;
  resolutionNotes?: string;
  createdAt: string;
  initiator: { id: number; name: string; email: string; profileImage?: string };
  respondent: { id: number; name: string; email: string; profileImage?: string };
  swapRequest?: {
    id: number;
    status: string;
    senderItem?: { id: number; title: string; size: string; condition: string };
    receiverItem?: { id: number; title: string; size: string; condition: string };
  };
  evidences?: { id: number; url: string; caption?: string; uploader?: { name: string } }[];
}

type StatusFilter = 'all' | 'opened' | 'resolved_cancel_swap' | 'resolved_dismissed';

const STATUS_META: Record<string, { label: string; tone: BadgeTone; icon: typeof Scale }> = {
  opened: { label: 'Opened', tone: 'warning', icon: AlertTriangle },
  under_review: { label: 'Under review', tone: 'info', icon: Scale },
  resolved_cancel_swap: { label: 'Swap cancelled', tone: 'success', icon: CheckCircle2 },
  resolved_dismissed: { label: 'Dismissed', tone: 'neutral', icon: XCircle },
  resolved_warning_issued: { label: 'Warning issued', tone: 'accent', icon: AlertTriangle },
  resolved_block_user: { label: 'User blocked', tone: 'danger', icon: XCircle },
};

const VERDICTS = [
  {
    value: 'resolved_cancel_swap',
    title: 'Cancel swap and order refund/return',
    description: 'Cancels the swap transaction and flags the offender account.',
  },
  {
    value: 'resolved_block_user',
    title: 'Block user account and cancel swap',
    description: 'Permanently suspends the offending user account and cancels the swap.',
  },
  {
    value: 'resolved_warning_issued',
    title: 'Issue formal platform warning',
    description: 'Sends an official warning notification to the respondent.',
  },
  {
    value: 'resolved_dismissed',
    title: 'Dismiss dispute (unfounded claim)',
    description: 'Rejects the claim and closes the case.',
  },
];

function DisputeStatus({ status }: { status: string }) {
  const meta = STATUS_META[status];
  if (!meta) return <Badge>{status}</Badge>;
  const Icon = meta.icon;
  return (
    <Badge tone={meta.tone} icon={<Icon size={12} />}>
      {meta.label}
    </Badge>
  );
}

const formatReason = (reason: string) => {
  const text = reason.replace(/_/g, ' ');
  return text.charAt(0).toUpperCase() + text.slice(1);
};

function Party({ label, person }: { label: string; person?: { name: string; email: string } }) {
  return (
    <div className="min-w-0">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="text-sm font-medium text-primary truncate">{person?.name ?? '—'}</p>
      <p className="text-xs text-muted-foreground truncate">{person?.email}</p>
    </div>
  );
}

export default function Disputes() {
  const { toast } = useToast();
  const [disputes, setDisputes] = useState<DisputeItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterStatus, setFilterStatus] = useState<StatusFilter>('all');
  const [selectedDispute, setSelectedDispute] = useState<DisputeItem | null>(null);

  // Tribunal modal resolution state
  const [verdictStatus, setVerdictStatus] = useState<string>('resolved_cancel_swap');
  const [targetBlockUser, setTargetBlockUser] = useState<'respondent' | 'initiator'>('respondent');
  const [resolutionNotes, setResolutionNotes] = useState<string>('');
  const [resolving, setResolving] = useState(false);
  const [zoomImage, setZoomImage] = useState<string | null>(null);

  useEffect(() => {
    fetchDisputes();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filterStatus]);

  const fetchDisputes = async () => {
    try {
      setLoading(true);
      const params: { status?: string } = {};
      if (filterStatus !== 'all') params.status = filterStatus;
      const res = await adminApi.disputes(params);
      setDisputes(res.items || []);
    } catch (err) {
      console.error('Failed to fetch disputes:', err);
      toast(err instanceof Error ? err.message : 'Failed to load disputes.', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleFinalizeResolution = async () => {
    if (!selectedDispute) return;
    try {
      setResolving(true);
      const blockUserId =
        verdictStatus === 'resolved_block_user'
          ? targetBlockUser === 'respondent'
            ? selectedDispute.respondent?.id
            : selectedDispute.initiator?.id
          : undefined;

      await adminApi.resolveDispute(selectedDispute.id, {
        status: verdictStatus,
        resolutionNotes: resolutionNotes || 'Admin tribunal arbitration decision finalized.',
        blockUserId,
      });
      toast(`Decision recorded for dispute #${selectedDispute.id}.`, 'success');
      setSelectedDispute(null);
      setResolutionNotes('');
      fetchDisputes();
    } catch (err) {
      console.error('Resolution failed:', err);
      toast(err instanceof Error ? err.message : 'Failed to record decision.', 'error');
    } finally {
      setResolving(false);
    }
  };

  const openCase = (dispute: DisputeItem) => {
    setSelectedDispute(dispute);
    setResolutionNotes(dispute.resolutionNotes || '');
  };

  const isOpenCase =
    selectedDispute && (selectedDispute.status === 'opened' || selectedDispute.status === 'under_review');

  return (
    <div className="space-y-4">
      <Toolbar>
        <SegmentedControl<StatusFilter>
          label="Filter disputes by status"
          value={filterStatus}
          onChange={setFilterStatus}
          options={[
            { value: 'all', label: 'All' },
            { value: 'opened', label: 'Opened' },
            { value: 'resolved_cancel_swap', label: 'Swap cancelled' },
            { value: 'resolved_dismissed', label: 'Dismissed' },
          ]}
        />
      </Toolbar>

      <Card flush>
        {loading ? (
          <LoadingState label="Loading disputes…" />
        ) : disputes.length === 0 ? (
          <EmptyState
            icon={<Scale size={18} />}
            title="No disputes found"
            description="There are no active or historical disputes matching this filter."
          />
        ) : (
          <Table minWidth={1000}>
            <thead>
              <tr>
                <Th>Case</Th>
                <Th className="w-[30%]">Claim</Th>
                <Th>Initiator</Th>
                <Th>Respondent</Th>
                <Th align="center">Evidence</Th>
                <Th>Status</Th>
                <Th align="right">
                  <span className="sr-only">Actions</span>
                </Th>
              </tr>
            </thead>
            <tbody>
              {disputes.map((d) => (
                <tr key={d.id} className={`${rowClass} align-top`}>
                  <Td className="whitespace-nowrap">
                    <p className="font-medium text-primary">#{d.id}</p>
                    <p className="text-xs text-muted-foreground">Swap #{d.swapRequestId}</p>
                    <p className="text-xs text-muted-foreground tabular-nums">{d.createdAt.slice(0, 10)}</p>
                  </Td>
                  <Td>
                    <p className="font-medium text-primary">{formatReason(d.reason)}</p>
                    <ExpandableText
                      text={d.description}
                      previewLines={2}
                      collapseThresholdChars={110}
                      className="text-sm text-muted-foreground"
                    />
                  </Td>
                  <Td className="max-w-[180px]">
                    <p className="font-medium text-primary truncate">{d.initiator?.name}</p>
                    <p className="text-xs text-muted-foreground truncate">{d.initiator?.email}</p>
                  </Td>
                  <Td className="max-w-[180px]">
                    <p className="font-medium text-primary truncate">{d.respondent?.name}</p>
                    <p className="text-xs text-muted-foreground truncate">{d.respondent?.email}</p>
                  </Td>
                  <Td align="center">
                    {d.evidences && d.evidences.length > 0 ? (
                      <span className="inline-flex items-center gap-1 text-sm text-primary tabular-nums">
                        <FileImage size={14} className="text-muted-foreground" />
                        {d.evidences.length}
                      </span>
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </Td>
                  <Td>
                    <DisputeStatus status={d.status} />
                  </Td>
                  <Td align="right">
                    <Button
                      size="sm"
                      variant={d.status === 'opened' ? 'primary' : 'secondary'}
                      icon={<Scale size={13} />}
                      onClick={() => openCase(d)}
                    >
                      {d.status === 'opened' ? 'Arbitrate' : 'View decision'}
                    </Button>
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>

      {/* Arbitration modal */}
      <Modal
        size="lg"
        isOpen={!!selectedDispute}
        onClose={() => !resolving && setSelectedDispute(null)}
        title={selectedDispute ? `Dispute #${selectedDispute.id}: ${formatReason(selectedDispute.reason)}` : ''}
        description={selectedDispute ? `Swap #${selectedDispute.swapRequestId} · opened ${selectedDispute.createdAt.slice(0, 10)}` : undefined}
        footer={
          isOpenCase ? (
            <>
              <Button disabled={resolving} onClick={() => setSelectedDispute(null)}>
                Cancel
              </Button>
              <Button variant="primary" loading={resolving} onClick={handleFinalizeResolution}>
                Finalize verdict
              </Button>
            </>
          ) : (
            <Button onClick={() => setSelectedDispute(null)}>Close</Button>
          )
        }
      >
        {selectedDispute && (
          <div className="space-y-5">
            <div className="flex items-center justify-between gap-3">
              <DisputeStatus status={selectedDispute.status} />
            </div>

            <div className="grid sm:grid-cols-2 gap-4 p-4 rounded-lg bg-subtle border border-border">
              <Party label="Initiator (claimant)" person={selectedDispute.initiator} />
              <Party label="Respondent" person={selectedDispute.respondent} />
            </div>

            <section>
              <h3 className="text-sm font-medium text-primary mb-1.5">Claim description</h3>
              <ExpandableText
                text={selectedDispute.description}
                previewLines={4}
                collapseThresholdChars={300}
                className="text-sm text-primary/80"
              />
            </section>

            <section className="grid sm:grid-cols-2 gap-4">
              {[
                { label: `Item offered (${selectedDispute.initiator?.name ?? '—'})`, item: selectedDispute.swapRequest?.senderItem },
                { label: `Item requested (${selectedDispute.respondent?.name ?? '—'})`, item: selectedDispute.swapRequest?.receiverItem },
              ].map(({ label, item }) => (
                <div key={label} className="p-3 rounded-lg border border-border">
                  <p className="text-xs text-muted-foreground">{label}</p>
                  <p className="text-sm font-medium text-primary mt-0.5">{item?.title || 'Clothing item'}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Size: {item?.size ?? '—'} · Condition: {item?.condition ?? '—'}
                  </p>
                </div>
              ))}
            </section>

            {selectedDispute.evidences && selectedDispute.evidences.length > 0 && (
              <section>
                <h3 className="text-sm font-medium text-primary mb-2">
                  Photo evidence ({selectedDispute.evidences.length})
                </h3>
                <div className="grid grid-cols-4 gap-2">
                  {selectedDispute.evidences.map((ev) => (
                    <button
                      key={ev.id}
                      type="button"
                      onClick={() => setZoomImage(ev.url)}
                      aria-label="Enlarge evidence photo"
                      className="rounded-lg overflow-hidden border border-border cursor-zoom-in"
                    >
                      <img src={ev.url} alt={ev.caption || 'Evidence'} className="w-full aspect-square object-cover" />
                    </button>
                  ))}
                </div>
              </section>
            )}

            {isOpenCase ? (
              <section className="space-y-4 pt-4 border-t border-border">
                <fieldset className="space-y-2">
                  <legend className="text-sm font-medium text-primary mb-2">Decision</legend>
                  {VERDICTS.map((v) => {
                    const checked = verdictStatus === v.value;
                    const danger = v.value === 'resolved_block_user';
                    return (
                      <div key={v.value}>
                        <label
                          className={`flex items-start gap-3 p-3 rounded-lg border cursor-pointer transition-colors ${
                            checked
                              ? danger
                                ? 'border-red-300 bg-red-50/60'
                                : 'border-accent/40 bg-accent-soft/60'
                              : 'border-border hover:bg-subtle'
                          }`}
                        >
                          <input
                            type="radio"
                            name="verdict"
                            value={v.value}
                            checked={checked}
                            onChange={(e) => setVerdictStatus(e.target.value)}
                            className={`mt-0.5 ${danger ? 'accent-red-600' : 'accent-[#2e4d3a]'}`}
                          />
                          <span>
                            <span className={`block text-sm font-medium ${danger ? 'text-red-800' : 'text-primary'}`}>
                              {v.title}
                            </span>
                            <span className="block text-xs text-muted-foreground mt-0.5">{v.description}</span>
                          </span>
                        </label>
                        {danger && checked && (
                          <div className="pl-9 pt-2">
                            <label htmlFor="block-target" className="block text-xs font-medium text-primary mb-1">
                              User to block
                            </label>
                            <select
                              id="block-target"
                              value={targetBlockUser}
                              onChange={(e) => setTargetBlockUser(e.target.value as 'respondent' | 'initiator')}
                              className={inputClass}
                            >
                              <option value="respondent">
                                Respondent: {selectedDispute.respondent?.name} ({selectedDispute.respondent?.email})
                              </option>
                              <option value="initiator">
                                Initiator: {selectedDispute.initiator?.name} ({selectedDispute.initiator?.email})
                              </option>
                            </select>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </fieldset>

                <div>
                  <label htmlFor="resolution-notes" className="block text-sm font-medium text-primary mb-1.5">
                    Decision notes
                  </label>
                  <textarea
                    id="resolution-notes"
                    value={resolutionNotes}
                    onChange={(e) => setResolutionNotes(e.target.value)}
                    placeholder="Explain the findings and decision. This is sent to both users."
                    rows={3}
                    className={textareaClass}
                  />
                </div>
              </section>
            ) : (
              <section className="p-4 rounded-lg bg-subtle border border-border">
                <h3 className="text-sm font-medium text-primary mb-1">Final decision</h3>
                <p className="text-sm text-primary/80 leading-relaxed">
                  {selectedDispute.resolutionNotes || 'No notes were recorded.'}
                </p>
              </section>
            )}
          </div>
        )}
      </Modal>

      {/* Photo zoom */}
      {zoomImage && (
        <div
          className="fixed inset-0 z-[60] bg-black/80 flex items-center justify-center p-4 cursor-zoom-out"
          onClick={() => setZoomImage(null)}
          role="presentation"
        >
          <img src={zoomImage} alt="Evidence enlarged" className="max-w-full max-h-[90vh] rounded-lg shadow-2xl object-contain" />
        </div>
      )}
    </div>
  );
}
