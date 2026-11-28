import { useEffect, useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowUpDown,
  CalendarCheck2,
  CheckCircle2,
  Clock,
  IndianRupee,
  ShieldAlert,
} from 'lucide-react';
import { AdminLayout } from '@/components/layout/AdminLayout';
import { Badge, statusTone } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Skeleton } from '@/components/ui/Skeleton';
import { useToast } from '@/components/ui/Toast';
import {
  useAdminDashboardQuery,
  useAuditEventsQuery,
  useResolveReviewTaskMutation,
  useReviewTasksQuery,
} from '@/hooks/useAdmin';
import { getActiveClinicId } from '@/lib/auth';
import { formatDateTime, formatMoney } from '@/lib/format';

type TaskSortKey = 'created_at' | 'task_type' | 'status';

const SHORT_DAY_FMT = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
});

function formatShortDay(isoDay: string): string {
  const d = new Date(`${isoDay}T00:00:00`);
  return Number.isNaN(d.getTime()) ? isoDay : SHORT_DAY_FMT.format(d);
}

export function Dashboard() {
  const { pushToast } = useToast();
  const [clinicId, setClinicId] = useState<string>(() => getActiveClinicId() || '');
  const [notesById, setNotesById] = useState<Record<string, string>>({});
  const [sortKey, setSortKey] = useState<TaskSortKey>('created_at');
  const [sortAsc, setSortAsc] = useState(false);

  useEffect(() => {
    const onClinicChanged = (e: Event) => {
      const custom = e as CustomEvent<string>;
      setClinicId(custom.detail);
    };
    window.addEventListener('astrix:clinic-changed', onClinicChanged);
    return () => window.removeEventListener('astrix:clinic-changed', onClinicChanged);
  }, []);

  const dashboardQuery = useAdminDashboardQuery(clinicId);
  const tasksQuery = useReviewTasksQuery(clinicId);
  const auditQuery = useAuditEventsQuery(clinicId);
  const resolveMutation = useResolveReviewTaskMutation(clinicId);

  const chartData = useMemo(() => {
    const events = auditQuery.data || [];
    const byDay = new Map<string, { day: string; transitions: number; confirmations: number }>();

    for (const ev of events) {
      const dayKey = ev.created_at.slice(0, 10);
      const entry = byDay.get(dayKey) || { day: dayKey, transitions: 0, confirmations: 0 };
      entry.transitions += 1;
      if (
        ev.event_type === 'SESSION_STATE_TRANSITION' &&
        (ev.details || '').includes('CONFIRMED')
      ) {
        entry.confirmations += 1;
      }
      byDay.set(dayKey, entry);
    }

    return Array.from(byDay.values()).sort((a, b) => a.day.localeCompare(b.day));
  }, [auditQuery.data]);

  const sortedTasks = useMemo(() => {
    const list = [...(tasksQuery.data || [])];
    list.sort((a, b) => {
      const cmp = String(a[sortKey]).localeCompare(String(b[sortKey]));
      return sortAsc ? cmp : -cmp;
    });
    return list;
  }, [tasksQuery.data, sortKey, sortAsc]);

  const toggleSort = (key: TaskSortKey) => {
    if (sortKey === key) {
      setSortAsc((prev) => !prev);
    } else {
      setSortKey(key);
      setSortAsc(true);
    }
  };

  const handleResolve = async (taskId: string) => {
    const resolutionNotes = notesById[taskId]?.trim() || 'Resolved by clinic operations team.';
    await resolveMutation.mutateAsync({ taskId, resolutionNotes });
    pushToast({ title: 'Review task resolved', tone: 'success' });
  };

  const stats = dashboardQuery.data;

  return (
    <AdminLayout
      title="Operations Dashboard"
      subtitle="Live clinic metrics, booking activity over time, and staff review queue"
    >
      <div className="space-y-6">
        {/* KPI Row */}
        {dashboardQuery.isLoading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <Skeleton className="h-24" />
            <Skeleton className="h-24" />
            <Skeleton className="h-24" />
            <Skeleton className="h-24" />
          </div>
        ) : stats ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              {
                label: 'Total Appointments',
                value: String(stats.total_appointments),
                icon: CalendarCheck2,
                tone: 'text-accent bg-accent-soft border-accent-border',
              },
              {
                label: 'Active Holds',
                value: String(stats.active_holds),
                icon: Clock,
                tone: 'text-warning bg-warning-soft border-warning-border',
              },
              {
                label: 'Open Review Tasks',
                value: String(stats.open_review_tasks),
                icon: ShieldAlert,
                tone: 'text-danger bg-danger-soft border-danger-border',
              },
              {
                label: 'Captured Revenue',
                value: formatMoney(stats.total_revenue_minor, stats.currency),
                icon: IndianRupee,
                tone: 'text-success bg-success-soft border-success-border',
              },
            ].map((kpi) => {
              const Icon = kpi.icon;
              return (
                <div
                  key={kpi.label}
                  className="rounded-[14px] glass-surface p-4 space-y-2"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-ink-muted">{kpi.label}</span>
                    <div
                      className={`h-7 w-7 rounded-full border flex items-center justify-center ${kpi.tone}`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                    </div>
                  </div>
                  <p className="font-serif text-2xl font-semibold text-ink">{kpi.value}</p>
                </div>
              );
            })}
          </div>
        ) : null}

        {/* Bookings & Activity Over Time (Recharts) */}
        <section className="rounded-[14px] glass-surface p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-serif text-base font-semibold text-ink">
                Bookings &amp; Session Activity Over Time
              </h2>
              <p className="text-xs text-ink-muted">
                Confirmed bookings and booking activity per day
              </p>
            </div>
            <Badge tone="neutral">
              {chartData.length === 1 ? '1 day' : `${chartData.length} days`}
            </Badge>
          </div>

          {auditQuery.isLoading ? (
            <Skeleton className="h-52 w-full" />
          ) : chartData.length === 0 ? (
            <div className="h-44 rounded-[14px] border border-dashed border-accent-border bg-white/45 flex items-center justify-center text-xs text-ink-muted">
              No booking or transition events recorded yet for this clinic.
            </div>
          ) : (
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                  <CartesianGrid stroke="#d6e9f2" strokeDasharray="3 3" vertical={false} />
                  <XAxis
                    dataKey="day"
                    tickFormatter={formatShortDay}
                    tick={{ fontSize: 11, fill: '#3e5c62' }}
                    axisLine={{ stroke: '#d6e9f2' }}
                    tickLine={false}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fontSize: 11, fill: '#3e5c62' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    labelFormatter={(label) => formatShortDay(String(label))}
                    contentStyle={{
                      backgroundColor: 'rgba(255,255,255,0.9)',
                      borderColor: '#b3dfe5',
                      borderRadius: '14px',
                      fontSize: '12px',
                      color: '#12343b',
                    }}
                  />
                  <Legend
                    iconType="circle"
                    iconSize={8}
                    wrapperStyle={{ fontSize: '12px', paddingTop: '8px', color: '#3e5c62' }}
                  />
                  <Area
                    type="monotone"
                    dataKey="transitions"
                    name="Session Events"
                    stroke="#0b4a63"
                    fill="#d6e9f2"
                    strokeWidth={1.5}
                    dot={{ r: 3.5 }}
                    activeDot={{ r: 5 }}
                  />
                  <Area
                    type="monotone"
                    dataKey="confirmations"
                    name="Confirmed Bookings"
                    stroke="#0e7490"
                    fill="#dceef5"
                    strokeWidth={2}
                    dot={{ r: 3.5 }}
                    activeDot={{ r: 5 }}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

        {/* Sortable Staff Review Queue Table */}
        <section className="rounded-[14px] glass-surface p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-serif text-base font-semibold text-ink">
                Staff Review &amp; Escalation Queue
              </h2>
              <p className="text-xs text-ink-muted">
                Bookings that need staff attention, such as late payments or sync problems
              </p>
            </div>
            <Badge tone="neutral">{sortedTasks.length} total</Badge>
          </div>

          {tasksQuery.isLoading ? (
            <Skeleton className="h-44 w-full" />
          ) : sortedTasks.length === 0 ? (
            <div className="rounded-[14px] border border-dashed border-accent-border bg-white/45 p-8 text-center text-xs text-ink-muted">
              No staff review tasks queued for this clinic.
            </div>
          ) : (
            <div className="overflow-x-auto rounded-[14px] border border-divider bg-white/50">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-border bg-canvas text-ink-muted">
                  <tr>
                    <th className="px-3.5 py-2.5 font-medium">
                      <button
                        type="button"
                        onClick={() => toggleSort('status')}
                        className="inline-flex items-center gap-1 hover:text-ink"
                      >
                        <span>Status</span>
                        <ArrowUpDown className="w-3 h-3" />
                      </button>
                    </th>
                    <th className="px-3.5 py-2.5 font-medium">
                      <button
                        type="button"
                        onClick={() => toggleSort('task_type')}
                        className="inline-flex items-center gap-1 hover:text-ink"
                      >
                        <span>Type</span>
                        <ArrowUpDown className="w-3 h-3" />
                      </button>
                    </th>
                    <th className="px-3.5 py-2.5 font-medium">Reason</th>
                    <th className="px-3.5 py-2.5 font-medium">
                      <button
                        type="button"
                        onClick={() => toggleSort('created_at')}
                        className="inline-flex items-center gap-1 hover:text-ink"
                      >
                        <span>Created</span>
                        <ArrowUpDown className="w-3 h-3" />
                      </button>
                    </th>
                    <th className="px-3.5 py-2.5 font-medium">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {sortedTasks.map((task) => (
                    <tr key={task.id} className="align-top hover:bg-canvas/60">
                      <td className="px-3.5 py-3 whitespace-nowrap">
                        <Badge tone={statusTone(task.status)} dot>
                          {task.status}
                        </Badge>
                      </td>
                      <td className="px-3.5 py-3 font-mono text-ink whitespace-nowrap">
                        {task.task_type}
                      </td>
                      <td className="px-3.5 py-3 text-ink-muted max-w-md">{task.reason}</td>
                      <td className="px-3.5 py-3 font-mono text-ink-subtle whitespace-nowrap">
                        {formatDateTime(task.created_at)}
                      </td>
                      <td className="px-3.5 py-3 min-w-[240px]">
                        {task.status === 'OPEN' ? (
                          <div className="flex items-center gap-1.5">
                            <Input
                              placeholder="Resolution note..."
                              value={notesById[task.id] || ''}
                              onChange={(e) =>
                                setNotesById((prev) => ({ ...prev, [task.id]: e.target.value }))
                              }
                            />
                            <Button
                              size="sm"
                              loading={resolveMutation.isPending}
                              onClick={() => handleResolve(task.id)}
                              iconLeft={<CheckCircle2 className="w-3.5 h-3.5" />}
                            >
                              Resolve
                            </Button>
                          </div>
                        ) : (
                          <span className="text-success">
                            {task.resolution_notes || 'Resolved'}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </AdminLayout>
  );
}
