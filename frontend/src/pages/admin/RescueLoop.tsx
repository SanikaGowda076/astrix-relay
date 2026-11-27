import { useEffect, useMemo, useState } from 'react';
import { ArrowUpDown, CheckCircle2, LifeBuoy } from 'lucide-react';
import { AdminLayout } from '@/components/layout/AdminLayout';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Badge, statusTone } from '@/components/ui/Badge';
import { Skeleton } from '@/components/ui/Skeleton';
import { useToast } from '@/components/ui/Toast';
import { FEATURED_CLINIC_SLUGS } from '@/api/clinics';
import { useClinicDoctorsQuery } from '@/hooks/useClinics';
import {
  useAuditEventsQuery,
  useDeclareDoctorUnavailabilityMutation,
  useResolveReviewTaskMutation,
  useReviewTasksQuery,
} from '@/hooks/useAdmin';
import { getActiveClinicId } from '@/lib/auth';
import { formatDateTime } from '@/lib/format';
import type { DoctorUnavailabilityResponse } from '@/types/api';

interface RescueCaseRow {
  id: string;
  source: 'review_task' | 'audit_event';
  category: string;
  targetRef: string;
  attemptsSummary: string;
  outcome: string;
  notes?: string | null;
  createdAt: string;
  canResolve: boolean;
}

type SortKey = 'createdAt' | 'category' | 'outcome';

export function RescueLoop() {
  const { pushToast } = useToast();
  const [clinicSlug, setClinicSlug] = useState<string>(FEATURED_CLINIC_SLUGS[0]);
  const [clinicId, setClinicId] = useState<string>(() => getActiveClinicId() || '');
  const [selectedDoctorId, setSelectedDoctorId] = useState('');
  const [reason, setReason] = useState('Doctor emergency leave');
  const [lastResult, setLastResult] = useState<DoctorUnavailabilityResponse | null>(null);
  const [notesById, setNotesById] = useState<Record<string, string>>({});
  const [sortKey, setSortKey] = useState<SortKey>('createdAt');
  const [sortAsc, setSortAsc] = useState(false);

  useEffect(() => {
    const onClinicChanged = (e: Event) => {
      setClinicId((e as CustomEvent<string>).detail);
    };
    window.addEventListener('astrix:clinic-changed', onClinicChanged);
    return () => window.removeEventListener('astrix:clinic-changed', onClinicChanged);
  }, []);

  const doctorsQuery = useClinicDoctorsQuery(clinicSlug);
  const tasksQuery = useReviewTasksQuery(clinicId);
  const auditQuery = useAuditEventsQuery(clinicId);
  const unavailabilityMutation = useDeclareDoctorUnavailabilityMutation(clinicId);
  const resolveMutation = useResolveReviewTaskMutation(clinicId);

  const doctors = doctorsQuery.data || [];

  useEffect(() => {
    if (doctors.length > 0 && !doctors.some((d) => d.id === selectedDoctorId)) {
      setSelectedDoctorId(doctors[0].id);
    }
  }, [doctors, selectedDoctorId]);

  const rescueCases: RescueCaseRow[] = useMemo(() => {
    const rows: RescueCaseRow[] = [];

    for (const task of tasksQuery.data || []) {
      rows.push({
        id: task.id,
        source: 'review_task',
        category: task.task_type,
        targetRef: task.appointment_id || task.session_id || task.id.slice(0, 8),
        attemptsSummary: task.reason,
        outcome: task.status,
        notes: task.resolution_notes,
        createdAt: task.created_at,
        canResolve: task.status === 'OPEN',
      });
    }

    for (const ev of auditQuery.data || []) {
      const details = ev.details || '';
      const isRecoveryAudit =
        ev.event_type === 'DOCTOR_UNAVAILABILITY_DISRUPTION' ||
        details.includes('RECOVERY_REQUIRED') ||
        details.includes('HOLD_EXPIRED') ||
        details.includes('PAID_UNCONFIRMED') ||
        details.includes('STAFF_REVIEW_REQUIRED');

      if (isRecoveryAudit) {
        rows.push({
          id: ev.id,
          source: 'audit_event',
          category: ev.event_type,
          targetRef: ev.actor_id.slice(0, 8),
          attemptsSummary: details || 'Recovery transition logged',
          outcome: details.includes('CONFIRMED')
            ? 'RECOVERED'
            : ev.event_type === 'DOCTOR_UNAVAILABILITY_DISRUPTION'
              ? 'OFFER_OR_ESCALATED'
              : 'IN_RECOVERY',
          createdAt: ev.created_at,
          canResolve: false,
        });
      }
    }

    rows.sort((a, b) => {
      const cmp = String(a[sortKey]).localeCompare(String(b[sortKey]));
      return sortAsc ? cmp : -cmp;
    });
    return rows;
  }, [tasksQuery.data, auditQuery.data, sortKey, sortAsc]);

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) setSortAsc((p) => !p);
    else {
      setSortKey(key);
      setSortAsc(true);
    }
  };

  const handleRunRescueLoop = async () => {
    if (!clinicId || !selectedDoctorId) return;
    const start = new Date();
    const end = new Date(start.getTime() + 48 * 3600 * 1000);
    const res = await unavailabilityMutation.mutateAsync({
      doctorId: selectedDoctorId,
      payload: {
        start_datetime: start.toISOString(),
        end_datetime: end.toISOString(),
        reason,
      },
    });
    setLastResult(res);
    pushToast({
      title: 'Rescue loop executed',
      description: `${res.impacted_count} impacted, ${res.offers_generated_count} offer(s) generated.`,
      tone: 'success',
    });
  };

  const handleResolveTask = async (taskId: string) => {
    const resolutionNotes = notesById[taskId]?.trim() || 'Resolved via Rescue Loop console.';
    await resolveMutation.mutateAsync({ taskId, resolutionNotes });
    pushToast({ title: 'Rescue case marked resolved', tone: 'success' });
  };

  const loading = tasksQuery.isLoading || auditQuery.isLoading;

  return (
    <AdminLayout
      title="Rescue Loop"
      subtitle="Failed, expired, and doctor-disrupted bookings with recovery attempts and outcomes"
    >
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-4 rounded-[8px] border border-border bg-surface p-5 space-y-4">
          <div className="flex items-center gap-2">
            <LifeBuoy className="w-4 h-4 text-accent" />
            <h2 className="font-serif text-base font-semibold text-ink">
              Trigger Doctor Disruption Rescue
            </h2>
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-medium text-ink">Clinic Catalog</label>
            <select
              value={clinicSlug}
              onChange={(e) => setClinicSlug(e.target.value)}
              className="w-full h-9 rounded-[6px] border border-border-strong bg-surface px-2.5 text-sm text-ink"
            >
              <option value="smilecare-dental">SmileCare Dental</option>
              <option value="harbour-family">Harbour Family Clinic</option>
            </select>
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-medium text-ink">Affected Doctor</label>
            <select
              value={selectedDoctorId}
              onChange={(e) => setSelectedDoctorId(e.target.value)}
              className="w-full h-9 rounded-[6px] border border-border-strong bg-surface px-2.5 text-sm text-ink"
            >
              {doctors.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name} ({d.specialization})
                </option>
              ))}
            </select>
          </div>

          <Input
            label="Unavailability Reason (next 48h)"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />

          <Button
            className="w-full"
            loading={unavailabilityMutation.isPending}
            onClick={handleRunRescueLoop}
          >
            Declare Unavailability &amp; Generate Offers
          </Button>

          {lastResult && (
            <div className="rounded-[6px] border border-accent-border bg-accent-soft p-3 text-xs space-y-1 text-ink">
              <p className="font-semibold">Rescue Run Summary</p>
              <p className="text-ink-muted">Impacted appointments: {lastResult.impacted_count}</p>
              <p className="text-ink-muted">
                Recovery offers generated: {lastResult.offers_generated_count}
              </p>
            </div>
          )}
        </div>

        <div className="lg:col-span-8 rounded-[8px] border border-border bg-surface p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-serif text-base font-semibold text-ink">
                Recovery Cases, Attempts &amp; Outcomes
              </h2>
              <p className="text-xs text-ink-muted">
                Combines escalation tasks (<code className="font-mono">paid_slot_lost</code>,{' '}
                <code className="font-mono">doctor_disruption_unresolved</code>,{' '}
                <code className="font-mono">external_write_uncertain</code>) and recovery audit transitions.
              </p>
            </div>
            <Badge tone="neutral">{rescueCases.length} case(s)</Badge>
          </div>

          {loading ? (
            <div className="space-y-2.5">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          ) : rescueCases.length === 0 ? (
            <div className="rounded-[6px] border border-dashed border-border-strong bg-canvas p-8 text-center text-xs text-ink-muted">
              No failed or disrupted bookings are currently in the rescue loop.
            </div>
          ) : (
            <div className="overflow-x-auto rounded-[6px] border border-border">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-border bg-canvas text-ink-muted">
                  <tr>
                    <th className="px-3.5 py-2.5 font-medium">
                      <button
                        type="button"
                        onClick={() => toggleSort('category')}
                        className="inline-flex items-center gap-1 hover:text-ink"
                      >
                        <span>Failure / Trigger</span>
                        <ArrowUpDown className="w-3 h-3" />
                      </button>
                    </th>
                    <th className="px-3.5 py-2.5 font-medium">Attempts &amp; Details</th>
                    <th className="px-3.5 py-2.5 font-medium">
                      <button
                        type="button"
                        onClick={() => toggleSort('outcome')}
                        className="inline-flex items-center gap-1 hover:text-ink"
                      >
                        <span>Outcome</span>
                        <ArrowUpDown className="w-3 h-3" />
                      </button>
                    </th>
                    <th className="px-3.5 py-2.5 font-medium">
                      <button
                        type="button"
                        onClick={() => toggleSort('createdAt')}
                        className="inline-flex items-center gap-1 hover:text-ink"
                      >
                        <span>Logged</span>
                        <ArrowUpDown className="w-3 h-3" />
                      </button>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {rescueCases.map((row) => (
                    <tr key={`${row.source}-${row.id}`} className="align-top hover:bg-canvas/60">
                      <td className="px-3.5 py-3 whitespace-nowrap">
                        <p className="font-mono font-medium text-ink">{row.category}</p>
                        <p className="font-mono text-[10px] text-ink-subtle">ref: {row.targetRef}</p>
                      </td>
                      <td className="px-3.5 py-3 text-ink-muted max-w-sm space-y-2">
                        <p>{row.attemptsSummary}</p>
                        {row.notes && (
                          <p className="text-success font-medium">Note: {row.notes}</p>
                        )}
                        {row.canResolve && (
                          <div className="flex items-center gap-1.5 pt-1">
                            <Input
                              placeholder="Resolution notes..."
                              value={notesById[row.id] || ''}
                              onChange={(e) =>
                                setNotesById((prev) => ({ ...prev, [row.id]: e.target.value }))
                              }
                            />
                            <Button
                              size="sm"
                              loading={resolveMutation.isPending}
                              onClick={() => handleResolveTask(row.id)}
                              iconLeft={<CheckCircle2 className="w-3.5 h-3.5" />}
                            >
                              Resolve
                            </Button>
                          </div>
                        )}
                      </td>
                      <td className="px-3.5 py-3 whitespace-nowrap">
                        <Badge tone={statusTone(row.outcome)} dot>
                          {row.outcome}
                        </Badge>
                      </td>
                      <td className="px-3.5 py-3 font-mono text-ink-subtle whitespace-nowrap">
                        {formatDateTime(row.createdAt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </AdminLayout>
  );
}
