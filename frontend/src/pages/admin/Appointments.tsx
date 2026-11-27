import React, { useEffect, useMemo, useState } from 'react';
import { ArrowUpDown, Plus, Search } from 'lucide-react';
import { AdminLayout } from '@/components/layout/AdminLayout';
import { Badge, statusTone } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Skeleton } from '@/components/ui/Skeleton';
import { appointmentsApi } from '@/api/appointments';
import { formatDateTime, formatMoney } from '@/lib/format';
import type { AppointmentDetailResponse } from '@/types/api';

type SortKey = 'public_id' | 'service_name' | 'doctor_name' | 'start_time' | 'fee_minor' | 'status';

export function Appointments() {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [lookupId, setLookupId] = useState('');
  const [rows, setRows] = useState<AppointmentDetailResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [sortKey, setSortKey] = useState<SortKey>('start_time');
  const [sortAsc, setSortAsc] = useState(false);

  const loadStoredAppointments = async (extraId?: string) => {
    setLoading(true);
    try {
      const raw = localStorage.getItem('astrix_recent_appointments');
      const ids: string[] = raw ? JSON.parse(raw) : [];
      const allIds = Array.from(new Set([...(extraId ? [extraId] : []), ...ids]));
      if (allIds.length === 0) {
        setRows([]);
        return;
      }
      const results = await Promise.all(
        allIds.map((id) => appointmentsApi.get(id, { silentError: true }).catch(() => null)),
      );
      setRows(results.filter(Boolean) as AppointmentDetailResponse[]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadStoredAppointments();
  }, []);

  const handleAddLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = lookupId.trim();
    if (!trimmed) return;
    const apt = await appointmentsApi.get(trimmed);
    const raw = localStorage.getItem('astrix_recent_appointments');
    const prev: string[] = raw ? JSON.parse(raw) : [];
    const next = Array.from(new Set([apt.public_id, ...prev])).slice(0, 20);
    localStorage.setItem('astrix_recent_appointments', JSON.stringify(next));
    setLookupId('');
    await loadStoredAppointments(apt.public_id);
  };

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = rows.filter((row) => {
      if (statusFilter !== 'ALL' && row.status.toUpperCase() !== statusFilter) return false;
      if (!q) return true;
      return (
        row.public_id.toLowerCase().includes(q) ||
        row.doctor_name.toLowerCase().includes(q) ||
        row.service_name.toLowerCase().includes(q)
      );
    });

    filtered.sort((a, b) => {
      const av = a[sortKey];
      const bv = b[sortKey];
      const cmp =
        typeof av === 'number' && typeof bv === 'number'
          ? av - bv
          : String(av).localeCompare(String(bv));
      return sortAsc ? cmp : -cmp;
    });

    return filtered;
  }, [rows, search, statusFilter, sortKey, sortAsc]);

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) setSortAsc((p) => !p);
    else {
      setSortKey(key);
      setSortAsc(true);
    }
  };

  return (
    <AdminLayout
      title="Appointments"
      subtitle="Filterable, sortable appointment directory (lookup by reference ID)"
    >
      <div className="space-y-4">
        <div className="rounded-[8px] border border-border bg-surface p-4 space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
            <div className="md:col-span-5">
              <Input
                label="Filter loaded appointments"
                placeholder="Search reference, doctor, or service..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                leftAddon={<Search className="w-3.5 h-3.5" />}
              />
            </div>

            <div className="md:col-span-3 space-y-1">
              <label className="block text-xs font-medium text-ink">Status</label>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="w-full h-9 rounded-[6px] border border-border-strong bg-surface px-2.5 text-sm text-ink focus:outline-none focus:border-accent"
              >
                <option value="ALL">All Statuses</option>
                <option value="CONFIRMED">CONFIRMED</option>
                <option value="RESCHEDULED">RESCHEDULED</option>
                <option value="COMPLETED">COMPLETED</option>
                <option value="CANCELLED">CANCELLED</option>
              </select>
            </div>

            <form onSubmit={handleAddLookup} className="md:col-span-4 flex gap-2 items-end">
              <Input
                label="Load Reference ID"
                placeholder="apt_..."
                value={lookupId}
                onChange={(e) => setLookupId(e.target.value)}
                className="font-mono"
              />
              <Button
                type="submit"
                variant="secondary"
                disabled={!lookupId.trim()}
                iconLeft={<Plus className="w-3.5 h-3.5" />}
              >
                Add
              </Button>
            </form>
          </div>
          <p className="text-[11px] text-ink-subtle">
            Note: Backend <code className="font-mono">admin/dashboard.py</code> does not expose a
            bulk <code className="font-mono">GET /admin/appointments</code> endpoint yet; this table
            displays appointments resolved via <code className="font-mono">GET /appointments/&#123;public_id&#125;</code>.
          </p>
        </div>

        <div className="rounded-[8px] border border-border bg-surface overflow-x-auto">
          {loading ? (
            <div className="p-4 space-y-2.5">
              <Skeleton className="h-9 w-full" />
              <Skeleton className="h-9 w-full" />
              <Skeleton className="h-9 w-full" />
            </div>
          ) : filteredRows.length === 0 ? (
            <div className="p-10 text-center text-xs text-ink-muted">
              No appointments loaded or matching your current filter. Book an appointment or load an{' '}
              <code className="font-mono text-ink">apt_...</code> reference ID above.
            </div>
          ) : (
            <table className="w-full text-left text-xs">
              <thead className="border-b border-border bg-canvas text-ink-muted">
                <tr>
                  {(
                    [
                      ['public_id', 'Reference'],
                      ['service_name', 'Service'],
                      ['doctor_name', 'Doctor'],
                      ['start_time', 'Scheduled Time'],
                      ['fee_minor', 'Fee'],
                      ['status', 'Status'],
                    ] as Array<[SortKey, string]>
                  ).map(([key, label]) => (
                    <th key={key} className="px-4 py-2.5 font-medium">
                      <button
                        type="button"
                        onClick={() => toggleSort(key)}
                        className="inline-flex items-center gap-1 hover:text-ink"
                      >
                        <span>{label}</span>
                        <ArrowUpDown className="w-3 h-3" />
                      </button>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filteredRows.map((apt) => (
                  <tr key={apt.public_id} className="hover:bg-canvas/60">
                    <td className="px-4 py-3 font-mono font-medium text-accent whitespace-nowrap">
                      {apt.public_id}
                    </td>
                    <td className="px-4 py-3 text-ink font-medium">{apt.service_name}</td>
                    <td className="px-4 py-3 text-ink-muted">{apt.doctor_name}</td>
                    <td className="px-4 py-3 font-mono text-ink-muted whitespace-nowrap">
                      {formatDateTime(apt.start_time)}
                    </td>
                    <td className="px-4 py-3 font-medium text-ink whitespace-nowrap">
                      {formatMoney(apt.fee_minor, apt.currency)}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <Badge tone={statusTone(apt.status)} dot>
                        {apt.status}
                      </Badge>
                    </td>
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
