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
      subtitle="PostgreSQL FOR UPDATE SKIP LOCKED worker health and clinic event activity"
    >
      <div className="space-y-4">
        <div className="rounded-[8px] border border-border bg-surface p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="h-8 w-8 rounded-[6px] border border-accent-border bg-accent-soft text-accent flex items-center justify-center">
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
              <p className="text-[11px] text-ink-muted mt-0.5">
                Note: Backend does not expose <code className="font-mono">GET /admin/jobs</code>{' '}
                yet; displaying recorded system/worker audit events below.
              </p>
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

        <div className="rounded-[8px] border border-border bg-surface overflow-x-auto">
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
              <thead className="border-b border-border bg-canvas text-ink-muted">
                <tr>
                  <th className="px-4 py-2.5 font-medium">
                    <button
                      type="button"
                      onClick={() => toggleSort('created_at')}
                      className="inline-flex items-center gap-1 hover:text-ink"
                    >
                      <span>Timestamp</span>
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="px-4 py-2.5 font-medium">
                    <button
                      type="button"
                      onClick={() => toggleSort('event_type')}
                      className="inline-flex items-center gap-1 hover:text-ink"
                    >
                      <span>Event</span>
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="px-4 py-2.5 font-medium">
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
              <tbody className="divide-y divide-border">
                {workerEvents.map((ev) => (
                  <tr key={ev.id} className="hover:bg-canvas/60">
                    <td className="px-4 py-3 font-mono text-ink-subtle whitespace-nowrap">
                      {formatDateTime(ev.created_at)}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <Badge tone={statusTone(ev.event_type)}>{ev.event_type}</Badge>
                    </td>
                    <td className="px-4 py-3 font-mono text-ink whitespace-nowrap">
                      {ev.actor_type}
                    </td>
                    <td className="px-4 py-3 text-ink-muted">{ev.details || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </AdminLayout>
  );
}
