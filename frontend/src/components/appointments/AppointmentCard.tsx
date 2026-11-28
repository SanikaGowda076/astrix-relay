import { Calendar, Clock, Download, LifeBuoy, RefreshCw, Stethoscope, XCircle } from 'lucide-react';
import { Badge, type BadgeTone } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { formatDateOnly, formatMoney, formatTimeOnly } from '@/lib/format';
import { appointmentsApi } from '@/api/appointments';
import type { AppointmentDetailResponse } from '@/types/api';

export function getAppointmentStatusMeta(status: string): {
  label: string;
  tone: BadgeTone;
} {
  const s = status.toUpperCase();
  if (s === 'CONFIRMED') return { label: 'Upcoming', tone: 'accent' };
  if (s === 'RESCHEDULED') return { label: 'Rescheduled', tone: 'warning' };
  if (s === 'COMPLETED') return { label: 'Completed', tone: 'success' };
  if (s === 'CANCELLED') return { label: 'Cancelled', tone: 'danger' };
  return { label: status.toLowerCase(), tone: 'neutral' };
}

interface AppointmentCardProps {
  appointment: AppointmentDetailResponse;
  onReschedule?: () => void;
  onCancel?: () => void;
  onEscalate?: () => void;
  onInspect?: () => void;
  isSelected?: boolean;
}

export function AppointmentCard({
  appointment,
  onReschedule,
  onCancel,
  onEscalate,
  onInspect,
  isSelected = false,
}: AppointmentCardProps) {
  const normalized = appointment.status.toUpperCase();
  const isTerminal = normalized === 'CANCELLED' || normalized === 'COMPLETED';
  const statusMeta = getAppointmentStatusMeta(appointment.status);

  return (
    <div
      className={`rounded-[14px] glass-surface p-5 space-y-4 transition-colors ${
        isSelected ? 'border-accent ring-1 ring-accent/40' : ''
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs font-semibold text-accent bg-[#DCEEF5] border border-accent-border px-2.5 py-0.5 rounded-full">
              {appointment.public_id}
            </span>
            <Badge tone={statusMeta.tone} dot>
              {statusMeta.label}
            </Badge>
          </div>
          <h3 className="font-serif text-lg font-semibold text-ink mt-2">
            {appointment.service_name}
          </h3>
          <p className="text-xs text-ink-muted flex items-center gap-1.5 mt-0.5">
            <Stethoscope className="w-3.5 h-3.5 text-accent" />
            <span>{appointment.doctor_name}</span>
          </p>
        </div>

        <div className="text-right">
          <p className="text-[11px] text-ink-subtle">Consultation Fee</p>
          <p className="text-base font-semibold text-ink">
            {formatMoney(appointment.fee_minor, appointment.currency)}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-[14px] bg-white/55 border border-divider p-3.5 text-xs">
        <div className="flex items-center gap-2.5">
          <Calendar className="w-4 h-4 text-accent shrink-0" />
          <div>
            <p className="text-ink-subtle text-[11px]">Date</p>
            <p className="font-medium text-ink">{formatDateOnly(appointment.start_time)}</p>
          </div>
        </div>
        <div className="flex items-center gap-2.5">
          <Clock className="w-4 h-4 text-accent shrink-0" />
          <div>
            <p className="text-ink-subtle text-[11px]">Time Window</p>
            <p className="font-medium text-ink">
              {formatTimeOnly(appointment.start_time)} – {formatTimeOnly(appointment.end_time)}
            </p>
          </div>
        </div>
      </div>

      {(appointment.external_calendar_id || appointment.external_reference) && (
        <div className="flex flex-wrap gap-3 text-[11px] font-mono text-ink-subtle">
          {appointment.external_calendar_id && (
            <span>Calendar ID: {appointment.external_calendar_id}</span>
          )}
          {appointment.external_reference && <span>Ref: {appointment.external_reference}</span>}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-divider">
        <a
          href={appointmentsApi.calendarIcsUrl(appointment.public_id)}
          download={`appointment_${appointment.public_id}.ics`}
          className="inline-flex items-center gap-1.5 rounded-full border border-accent-border bg-surface backdrop-blur-[12px] px-3 py-1.5 text-xs font-medium text-ink hover:bg-white shadow-sm transition-colors"
        >
          <Download className="w-3.5 h-3.5 text-accent" />
          <span>Add to calendar</span>
        </a>

        {!isTerminal && onReschedule && (
          <Button
            size="sm"
            variant="outline"
            onClick={onReschedule}
            iconLeft={<RefreshCw className="w-3.5 h-3.5" />}
          >
            Reschedule
          </Button>
        )}

        {!isTerminal && onCancel && (
          <Button
            size="sm"
            variant="danger"
            onClick={onCancel}
            iconLeft={<XCircle className="w-3.5 h-3.5" />}
          >
            Cancel
          </Button>
        )}

        {onInspect && (
          <Button size="sm" variant="ghost" onClick={onInspect}>
            History &amp; Recovery
          </Button>
        )}

        {onEscalate && (
          <Button
            size="sm"
            variant="ghost"
            onClick={onEscalate}
            iconLeft={<LifeBuoy className="w-3.5 h-3.5" />}
          >
            Staff Help
          </Button>
        )}
      </div>
    </div>
  );
}
