import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowRight,
  CalendarPlus,
  Check,
  CheckCircle2,
  Copy,
  Download,
} from 'lucide-react';
import { PublicLayout } from '@/components/layout/PublicLayout';
import { AppointmentCard } from '@/components/appointments/AppointmentCard';
import { PolicyNote } from '@/components/appointments/PolicyNote';
import { Button } from '@/components/ui/Button';
import { Skeleton } from '@/components/ui/Skeleton';
import { appointmentsApi } from '@/api/appointments';
import { useAppointmentQuery } from '@/hooks/useAppointments';

export function Confirmation() {
  const { publicId = '' } = useParams<{ publicId: string }>();
  const { data: appointment, isLoading, isError, error } = useAppointmentQuery(publicId);
  const [copied, setCopied] = useState(false);

  const handleCopyRef = async () => {
    if (!appointment) return;
    try {
      await navigator.clipboard.writeText(appointment.public_id);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // clipboard blocked in non-HTTPS context
    }
  };

  return (
    <PublicLayout pageTitle={appointment ? `Confirmed ${appointment.public_id}` : 'Confirmation'}>
      <div className="mx-auto max-w-3xl px-4 sm:px-6 py-10 space-y-5">
        {isLoading ? (
          <div className="space-y-4">
            <Skeleton className="h-28 w-full" />
            <Skeleton className="h-52 w-full" />
          </div>
        ) : isError || !appointment ? (
          <div className="rounded-[8px] border border-border bg-surface p-8 text-center space-y-3">
            <h1 className="font-serif text-xl font-semibold text-ink">
              Appointment could not be loaded
            </h1>
            <p className="text-xs text-ink-muted">
              {error instanceof Error ? error.message : 'Check the reference number and try again.'}
            </p>
            <Link to="/appointments">
              <Button size="sm" variant="outline">
                Find Appointment
              </Button>
            </Link>
          </div>
        ) : (
          <>
            <div className="rounded-[12px] border border-success-border bg-success-soft p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-card">
              <div className="flex items-start gap-3">
                <div className="h-9 w-9 rounded-[6px] bg-success text-white flex items-center justify-center shrink-0">
                  <CheckCircle2 className="w-5 h-5" />
                </div>
                <div>
                  <h1 className="font-serif text-xl font-semibold text-ink">
                    Appointment Confirmed
                  </h1>
                  <p className="text-xs text-ink-muted mt-0.5">
                    Payment verified and synchronized with the clinic schedule.
                  </p>
                </div>
              </div>

              <a
                href={appointmentsApi.calendarIcsUrl(appointment.public_id)}
                download={`appointment_${appointment.public_id}.ics`}
                className="shrink-0"
              >
                <Button size="md" iconLeft={<Download className="w-4 h-4" />}>
                  Add to calendar
                </Button>
              </a>
            </div>

            {/* Reference Number Banner */}
            <div className="rounded-[8px] border border-border bg-surface p-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-[11px] font-medium text-ink-subtle">
                  Appointment Reference Number
                </p>
                <p className="font-mono text-base font-semibold text-ink mt-0.5">
                  {appointment.public_id}
                </p>
                {appointment.external_reference && (
                  <p className="font-mono text-[11px] text-ink-muted mt-0.5">
                    Clinic Client Ref: {appointment.external_reference}
                  </p>
                )}
              </div>

              <Button
                size="sm"
                variant="outline"
                onClick={handleCopyRef}
                iconLeft={copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              >
                {copied ? 'Copied' : 'Copy Reference'}
              </Button>
            </div>

            <AppointmentCard appointment={appointment} />
            <PolicyNote />

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <Link to={`/appointments?id=${encodeURIComponent(appointment.public_id)}`}>
                <Button variant="outline" iconRight={<ArrowRight className="w-4 h-4" />}>
                  Manage, Reschedule, or Cancel
                </Button>
              </Link>
              <Link to="/book/smilecare-dental">
                <Button variant="ghost" iconLeft={<CalendarPlus className="w-4 h-4" />}>
                  Book Another Visit
                </Button>
              </Link>
            </div>
          </>
        )}
      </div>
    </PublicLayout>
  );
}
