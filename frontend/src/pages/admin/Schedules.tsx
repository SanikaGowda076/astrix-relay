import { useEffect, useMemo, useState } from 'react';
import { ArrowUpDown, CalendarOff } from 'lucide-react';
import { AdminLayout } from '@/components/layout/AdminLayout';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Skeleton } from '@/components/ui/Skeleton';
import { useToast } from '@/components/ui/Toast';
import { FEATURED_CLINIC_SLUGS } from '@/api/clinics';
import { useClinicDoctorsQuery } from '@/hooks/useClinics';
import { useDeclareDoctorUnavailabilityMutation } from '@/hooks/useAdmin';
import { getActiveClinicId } from '@/lib/auth';

type SortKey = 'name' | 'specialization' | 'languages';

export function Schedules() {
  const { pushToast } = useToast();
  const [clinicSlug, setClinicSlug] = useState<string>(FEATURED_CLINIC_SLUGS[0]);
  const [clinicId, setClinicId] = useState<string>(() => getActiveClinicId() || '');
  const [selectedDoctorId, setSelectedDoctorId] = useState('');
  const [reason, setReason] = useState('Scheduled medical leave');
  const [hours, setHours] = useState('24');
  const [sortKey, setSortKey] = useState<SortKey>('name');
  const [sortAsc, setSortAsc] = useState(true);

  useEffect(() => {
    const onClinicChanged = (e: Event) => {
      setClinicId((e as CustomEvent<string>).detail);
    };
    window.addEventListener('astrix:clinic-changed', onClinicChanged);
    return () => window.removeEventListener('astrix:clinic-changed', onClinicChanged);
  }, []);

  const doctorsQuery = useClinicDoctorsQuery(clinicSlug);
  const unavailabilityMutation = useDeclareDoctorUnavailabilityMutation(clinicId);

  const doctors = doctorsQuery.data || [];

  useEffect(() => {
    if (doctors.length > 0 && !doctors.some((d) => d.id === selectedDoctorId)) {
      setSelectedDoctorId(doctors[0].id);
    }
  }, [doctors, selectedDoctorId]);

  const sortedDoctors = useMemo(() => {
    const list = [...doctors];
    list.sort((a, b) => {
      const cmp = String(a[sortKey]).localeCompare(String(b[sortKey]));
      return sortAsc ? cmp : -cmp;
    });
    return list;
  }, [doctors, sortKey, sortAsc]);

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) setSortAsc((p) => !p);
    else {
      setSortKey(key);
      setSortAsc(true);
    }
  };

  const handleDeclareUnavailability = async () => {
    if (!clinicId || !selectedDoctorId) {
      pushToast({ title: 'Select an active clinic & doctor', tone: 'warning' });
      return;
    }
    const start = new Date();
    const end = new Date(start.getTime() + Number(hours || 24) * 3600 * 1000);
    const res = await unavailabilityMutation.mutateAsync({
      doctorId: selectedDoctorId,
      payload: {
        start_datetime: start.toISOString(),
        end_datetime: end.toISOString(),
        reason,
      },
    });
    pushToast({
      title: 'Schedule exception recorded',
      description: `Impacted: ${res.impacted_count}, Offers generated: ${res.offers_generated_count}`,
      tone: 'success',
    });
  };

  return (
    <AdminLayout
      title="Schedules & Leave Exceptions"
      subtitle="Clinician weekly schedules and emergency unavailability blocks"
    >
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8 rounded-[8px] border border-border bg-surface p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-serif text-base font-semibold text-ink">
                Clinician Schedule Rules
              </h2>
              <p className="text-xs text-ink-muted">
                Seeded clinic hours (no separate <code className="font-mono">GET /admin/schedules</code>{' '}
                route exposed in backend yet)
              </p>
            </div>
            <select
              value={clinicSlug}
              onChange={(e) => setClinicSlug(e.target.value)}
              className="h-8 rounded-[6px] border border-border-strong bg-canvas px-2.5 text-xs font-medium text-ink"
            >
              <option value="smilecare-dental">smilecare-dental</option>
              <option value="harbour-family">harbour-family</option>
            </select>
          </div>

          {doctorsQuery.isLoading ? (
            <div className="space-y-2.5">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          ) : sortedDoctors.length === 0 ? (
            <div className="rounded-[6px] border border-dashed border-border-strong bg-canvas p-8 text-center text-xs text-ink-muted">
              No clinicians found for {clinicSlug}.
            </div>
          ) : (
            <div className="overflow-x-auto rounded-[6px] border border-border">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-border bg-canvas text-ink-muted">
                  <tr>
                    <th className="px-3.5 py-2.5 font-medium">
                      <button
                        type="button"
                        onClick={() => toggleSort('name')}
                        className="inline-flex items-center gap-1 hover:text-ink"
                      >
                        <span>Doctor</span>
                        <ArrowUpDown className="w-3 h-3" />
                      </button>
                    </th>
                    <th className="px-3.5 py-2.5 font-medium">
                      <button
                        type="button"
                        onClick={() => toggleSort('specialization')}
                        className="inline-flex items-center gap-1 hover:text-ink"
                      >
                        <span>Specialization</span>
                        <ArrowUpDown className="w-3 h-3" />
                      </button>
                    </th>
                    <th className="px-3.5 py-2.5 font-medium">Weekly Hours</th>
                    <th className="px-3.5 py-2.5 font-medium">
                      <button
                        type="button"
                        onClick={() => toggleSort('languages')}
                        className="inline-flex items-center gap-1 hover:text-ink"
                      >
                        <span>Languages</span>
                        <ArrowUpDown className="w-3 h-3" />
                      </button>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {sortedDoctors.map((doc) => (
                    <tr key={doc.id} className="hover:bg-canvas/60">
                      <td className="px-3.5 py-3">
                        <p className="font-medium text-ink">{doc.name}</p>
                        <p className="font-mono text-[10px] text-ink-subtle">{doc.public_id}</p>
                      </td>
                      <td className="px-3.5 py-3">
                        <Badge tone="accent">{doc.specialization}</Badge>
                      </td>
                      <td className="px-3.5 py-3 font-mono text-ink-muted">
                        Mon–Fri 09:00–17:00 · Sat 09:00–13:00
                      </td>
                      <td className="px-3.5 py-3 font-mono text-ink-subtle">{doc.languages}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="lg:col-span-4 rounded-[8px] border border-border bg-surface p-5 space-y-4">
          <div className="flex items-center gap-2">
            <CalendarOff className="w-4 h-4 text-danger" />
            <h2 className="font-serif text-base font-semibold text-ink">
              Declare Unavailability
            </h2>
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-medium text-ink">Doctor</label>
            <select
              value={selectedDoctorId}
              onChange={(e) => setSelectedDoctorId(e.target.value)}
              className="w-full h-9 rounded-[6px] border border-border-strong bg-surface px-2.5 text-sm text-ink focus:outline-none focus:border-accent"
            >
              {doctors.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>

          <Input
            type="number"
            label="Duration (hours from now)"
            value={hours}
            onChange={(e) => setHours(e.target.value)}
          />

          <Input
            label="Reason"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />

          <Button
            variant="danger"
            className="w-full"
            loading={unavailabilityMutation.isPending}
            onClick={handleDeclareUnavailability}
          >
            Block Schedule &amp; Run Rescue Loop
          </Button>
        </div>
      </div>
    </AdminLayout>
  );
}
