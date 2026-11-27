import { useEffect, useMemo, useState } from 'react';
import { ArrowUpDown, RefreshCw, Search } from 'lucide-react';
import { AdminLayout } from '@/components/layout/AdminLayout';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Skeleton } from '@/components/ui/Skeleton';
import { useAuditEventsQuery } from '@/hooks/useAdmin';
import { getActiveClinicId } from '@/lib/auth';
import { formatDateTime } from '@/lib/format';

type SortKey = 'created_at' | 'event_type' | 'actor_type';

export function AuditLog() {
  const [clinicId, setClinicId] = useState<string>(() => getActiveClinicId() || '');
  const [query, setQuery] = useState('');
  const [actorFilter, setActorFilter] = useState('ALL');
  const [sortKey, setSortKey] = useState<SortKey>('created_at');
  const [sortAsc, setSortAsc] = useState(false);

  useEffect(() => {
    const onClinicChanged = (e: Event) => {
      setClinicId((e as CustomEvent<string>).detail);
    };
    window.addEventListener('astrix:clinic-changed', onClinicChanged);
    return () => window.removeEventListener('astrix:clinic-changed', onClinicChanged);
  }, []);

  const auditQuery = useAuditEventsQuery(clinicId);
  const events = auditQuery.data || [];

  const actorTypes = useMemo(
    () => Array.from(new Set(events.map((e) => e.actor_type))).sort(),
    [events],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = events.filter((ev) => {
      if (actorFilter !== 'ALL' && ev.actor_type !== actorFilter) return false;
      if (!q) return true;
      return (
        ev.event_type.toLowerCase().includes(q) ||
        ev.actor_type.toLowerCase().includes(q) ||
        ev.actor_id.toLowerCase().includes(q) ||
        (ev.details || '').toLowerCase().includes(q)
      );
    });

    list.sort((a, b) => {
      const cmp = String(a[sortKey]).localeCompare(String(b[sortKey]));
      return sortAsc ? cmp : -cmp;
    });
    return list;
  }, [events, query, actorFilter, sortKey, sortAsc]);

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) setSortAsc((p) => !p);
    else {
      setSortKey(key);
      setSortAsc(true);
    }
  };

  return (
    <AdminLayout
      title="Immutable Audit Log"
      subtitle="Session transitions, AI tool calls, and doctor unavailability records (latest 100)"
    >
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 justify-between">
          <div className="flex flex-1 flex-col sm:flex-row gap-2.5 max-w-2xl">
            <Input
              placeholder="Filter by event, actor ID, or details..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              leftAddon={<Search className="w-3.5 h-3.5" />}
            />
            <select
              value={actorFilter}
              onChange={(e) => setActorFilter(e.target.value)}
              className="h-9 rounded-[6px] border border-border-strong bg-surface px-2.5 text-xs font-medium text-ink"
            >
              <option value="ALL">All Actors</option>
              {actorTypes.map((actor) => (
                <option key={actor} value={actor}>
                  {actor}
                </option>
              ))}
            </select>
          </div>

          <Button
            size="sm"
            variant="outline"
            loading={auditQuery.isFetching}
            onClick={() => auditQuery.refetch()}
            iconLeft={<RefreshCw className="w-3.5 h-3.5" />}
          >
            Reload Audit Trail
          </Button>
        </div>

        <div className="rounded-[8px] border border-border bg-surface overflow-x-auto">
          {auditQuery.isLoading ? (
            <div className="p-4 space-y-2.5">
              <Skeleton className="h-9 w-full" />
              <Skeleton className="h-9 w-full" />
              <Skeleton className="h-9 w-full" />
            </div>
          ) : filtered.length === 0 ? (
            <div className="p-10 text-center text-xs text-ink-muted">
              No matching audit events found for this clinic.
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
                      <span>Event Type</span>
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
                {filtered.map((ev) => (
                  <tr key={ev.id} className="hover:bg-canvas/60">
                    <td className="px-4 py-3 font-mono text-ink-subtle whitespace-nowrap">
                      {formatDateTime(ev.created_at)}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <Badge tone="neutral">{ev.event_type}</Badge>
                    </td>
                    <td className="px-4 py-3 font-mono text-ink whitespace-nowrap">
                      {ev.actor_type}:{ev.actor_id.slice(0, 8)}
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
