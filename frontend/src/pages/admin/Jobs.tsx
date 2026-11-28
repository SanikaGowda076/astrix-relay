import { useMemo, useState } from 'react';
import { ArrowUpDown, RefreshCw, ServerCog } from 'lucide-react';
import { AdminLayout } from '@/components/layout/AdminLayout';
import { Badge, statusTone } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Skeleton } from '@/components/ui/Skeleton';
import { useAuditEventsQuery } from '@/hooks/useAdmin';
import { useHealthReadyQuery } from '@/hooks/useClinics';
import { getActiveClinicId } from '@/lib/auth';
import { formatDateTime } from '@/lib/format';

type SortKey = 'created_at' | 'event_type' | 'actor_type';

function toSentenceCaseState(raw: string): string {
  const words = raw.trim().replace(/_/g, ' ').toLowerCase();
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : raw;
}

function formatActorLabel(actorType: string): string {
  return actorType.toLowerCase() === 'system' ? 'System' : actorType;
}

function formatAuditDetails(details?: string | null): {
  transition?: string;
  reason?: string;
  fallback: string;
} {
  if (!details) return { fallback: '—' };

  const match = details.match(
    /^From\s+([A-Z0-9_]+)\s+to\s+([A-Z0-9_]+)\s*\.?\s*(?:Reason:\s*(.*))?$/i,
  );
  if (match) {
    const fromState = toSentenceCaseState(match[1]);
    const toState = toSentenceCaseState(match[2]);
    const reason = (match[3] || '').trim();
    return {
      transition: `${fromState} → ${toState}`,
      reason: reason || undefined,
      fallback: details,
    };
  }

  const normalized = details.replace(/\b[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)+\b/g, (token) =>
    toSentenceCaseState(token),
  );
  return { fallback: normalized };
}

export function Jobs() {
  const clinicId = getActiveClinicId() || '';
  const healthQuery = useHealthReadyQuery();
  const auditQuery = useAuditEventsQuery(clinicId);
  const [sortKey, setSortKey] = useState<SortKey>('created_at');
  const [sortAsc, setSortAsc] = useState(false);

  const workerEvents = useMemo(() => {
    const list = [...(auditQuery.data || [])];
    list.sort((a, b) => {
      const cmp = String(a[sortKey]).localeCompare(String(b[sortKey]));
      return sortAsc ? cmp : -cmp;
    });
    return list;
  }, [auditQuery.data, sortKey, sortAsc]);

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) setSortAsc((p) => !p);
    else {
      setSortKey(key);
      setSortAsc(true);
    }
  };

  return (
    <AdminLayout
      title="Background Worker & Outbox Telemetry"
      subtitle="Background worker status and recent booking activity"
    >
      <div className="space-y-4">
        <div className="rounded-[14px] glass-surface p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="h-8 w-8 rounded-full border border-accent-border bg-[#DCEEF5] text-accent flex items-center justify-center">
              <ServerCog className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-ink">API &amp; Database Worker Readiness</span>
                {healthQuery.isLoading ? (
                  <Skeleton className="h-4 w-16" />
                ) : (
                  <Badge
                    tone={healthQuery.data?.status === 'ready' ? 'success' : 'danger'}
                    dot
                  >
                    {healthQuery.data?.status || 'unknown'}
                  </Badge>
                )}
              </div>
            </div>
          </div>

          <Button
            size="sm"
            variant="outline"
            loading={auditQuery.isFetching || healthQuery.isFetching}
            onClick={() => {
              healthQuery.refetch();
              auditQuery.refetch();
            }}
            iconLeft={<RefreshCw className="w-3.5 h-3.5" />}
          >
            Refresh
          </Button>
        </div>

        <div className="rounded-[14px] glass-surface overflow-x-auto">
          {auditQuery.isLoading ? (
            <div className="p-4 space-y-2.5">
              <Skeleton className="h-9 w-full" />
              <Skeleton className="h-9 w-full" />
              <Skeleton className="h-9 w-full" />
            </div>
          ) : workerEvents.length === 0 ? (
            <div className="p-10 text-center text-xs text-ink-muted">
              No background worker or system events logged yet for this clinic.
            </div>
          ) : (
            <table className="w-full text-left text-xs">
              <thead className="border-b border-divider bg-canvas text-ink-muted">
                <tr>
                  <th className="px-4 py-2.5 font-medium whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => toggleSort('created_at')}
                      className="inline-flex items-center gap-1 hover:text-ink"
                    >
                      <span>Timestamp</span>
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="px-4 py-2.5 font-medium whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => toggleSort('event_type')}
                      className="inline-flex items-center gap-1 hover:text-ink"
                    >
                      <span>Event</span>
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="px-4 py-2.5 font-medium whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => toggleSort('actor_type')}
                      className="inline-flex items-center gap-1 hover:text-ink"
                    >
                      <span>Actor</span>
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="px-4 py-2.5 font-medium">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-divider">
                {workerEvents.map((ev) => {
                  const parsed = formatAuditDetails(ev.details);
                  const isTransition = ev.event_type === 'SESSION_STATE_TRANSITION';

                  return (
                    <tr key={ev.id} className="align-top hover:bg-canvas/60">
                      <td className="px-4 py-3 font-mono text-ink-subtle whitespace-nowrap">
                        {formatDateTime(ev.created_at)}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        {isTransition ? (
                          <span
                            title={ev.event_type}
                            className="font-medium text-ink"
                          >
                            Booking status changed
                          </span>
                        ) : (
                          <span title={ev.event_type}>
                            <Badge tone={statusTone(ev.event_type)}>{ev.event_type}</Badge>
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-ink font-medium whitespace-nowrap">
                        {formatActorLabel(ev.actor_type)}
                      </td>
                      <td
                        title={ev.details || undefined}
                        className="px-4 py-3 min-w-[220px] max-w-md whitespace-normal break-words leading-snug"
                      >
                        {parsed.transition ? (
                          <>
                            <span className="font-medium text-ink">{parsed.transition}</span>
                            {parsed.reason && (
                              <span className="text-ink-muted"> · {parsed.reason}</span>
                            )}
                          </>
                        ) : (
                          <span className="text-ink-muted">{parsed.fallback}</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </AdminLayout>
  );
}
