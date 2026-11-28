import React, { useEffect, useState } from 'react';
import { Check, Pencil, ShieldCheck } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { cn } from '@/lib/cn';
import { formatDateOnly, formatFriendlyDateTime, formatMoney } from '@/lib/format';

export interface BookingPactState {
  version: number;
  serviceName?: string;
  doctorName?: string;
  slotStartTime?: string;
  slotTimezone?: string;
  datePreference?: string;
  timeWindow?: string;
  feeMinor?: number | null;
  maxBudgetMinor?: number | null;
  currency?: string;
  accessibilityRequirements: string[];
  allowDoctorChange: boolean;
  approvalSource: string;
  cancellationPolicyText?: string;
}

interface PactCardProps {
  pact: BookingPactState;
  canConfirm?: boolean;
  isConfirmedHold?: boolean;
  confirming?: boolean;
  onConfirm?: () => void;
  onEdit?: () => void;
}

export const PactCard = React.memo(function PactCard({
  pact,
  canConfirm = false,
  isConfirmedHold = false,
  confirming = false,
  onConfirm,
  onEdit,
}: PactCardProps) {
  const [entered, setEntered] = useState(false);

  useEffect(() => {
    const id = window.requestAnimationFrame(() => setEntered(true));
    return () => window.cancelAnimationFrame(id);
  }, []);

  const displayPrice =
    pact.feeMinor !== undefined && pact.feeMinor !== null
      ? formatMoney(pact.feeMinor, pact.currency || 'INR')
      : pact.maxBudgetMinor
        ? `<= ${formatMoney(pact.maxBudgetMinor, pact.currency || 'INR')}`
        : 'Shown per slot';

  return (
    <div
      className={cn(
        'rounded-[14px] glass-surface p-5 space-y-4 transition-all duration-200 ease-out',
        entered ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-1',
      )}
    >
      <div className="flex items-center justify-between gap-2 border-b border-divider pb-3">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-accent" />
          <h3 className="font-serif text-base font-semibold text-ink">Your booking summary</h3>
        </div>
        <div className="flex items-center gap-2">
          {/(dental|tooth|teeth|root|crown|clean)/i.test(pact.serviceName || '') && (
            <img
              src={
                /(clean|scaling|polish|hygiene)/i.test(pact.serviceName || '')
                  ? '/images/dental-cleaning.jpg'
                  : '/images/dental-care.jpg'
              }
              alt="Dental care treatment"
              className="h-7 w-10 rounded-[14px] object-cover object-top border border-border shrink-0"
            />
          )}
          {isConfirmedHold && (
            <Badge tone="success" dot>
              Held
            </Badge>
          )}
        </div>
      </div>

      <dl className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
        <div className="rounded-[14px] border border-divider bg-white/55 p-3">
          <dt className="text-[11px] text-ink-subtle">Service</dt>
          <dd className="font-medium text-ink mt-0.5 truncate">
            {pact.serviceName || 'Select a service'}
          </dd>
        </div>

        <div className="rounded-[14px] border border-divider bg-white/55 p-3">
          <dt className="text-[11px] text-ink-subtle">Doctor</dt>
          <dd className="font-medium text-ink mt-0.5 truncate">
            {pact.doctorName || (pact.allowDoctorChange ? 'Any eligible doctor' : 'Not specified')}
          </dd>
        </div>

        <div className="rounded-[14px] border border-divider bg-white/55 p-3">
          <dt className="text-[11px] text-ink-subtle">Time</dt>
          <dd className="font-medium text-ink mt-0.5">
            {pact.slotStartTime
              ? formatFriendlyDateTime(pact.slotStartTime, pact.slotTimezone)
              : `${
                  pact.datePreference
                    ? formatDateOnly(`${pact.datePreference}T00:00:00`, pact.slotTimezone)
                    : 'Flexible'
                }${pact.timeWindow ? ` · ${pact.timeWindow}` : ''}`}
          </dd>
        </div>

        <div className="rounded-[14px] border border-divider bg-white/55 p-3">
          <dt className="text-[11px] text-ink-subtle">Price</dt>
          <dd className="font-semibold text-ink mt-0.5">{displayPrice}</dd>
        </div>
      </dl>

      <div className="rounded-[14px] border border-divider bg-white/55 p-3 text-xs text-ink-muted space-y-1">
        <p className="font-medium text-ink">Cancellation policy</p>
        <p className="leading-relaxed">
          {pact.cancellationPolicyText ||
            'Free cancellation (100% refund) up to 24 hours before appointment start time.'}
        </p>
        {pact.accessibilityRequirements.length > 0 && (
          <p className="text-success font-medium">
            Accessibility locked: {pact.accessibilityRequirements.join(', ')}
          </p>
        )}
      </div>

      {(onConfirm || onEdit) && (
        <div
          className={cn(
            'flex flex-wrap items-center gap-2.5 pt-1',
            onConfirm &&
              canConfirm &&
              !isConfirmedHold &&
              'fixed bottom-0 inset-x-0 z-20 border-t border-border bg-surface/95 backdrop-blur-sm p-3 sm:static sm:z-auto sm:border-t-0 sm:bg-transparent sm:backdrop-blur-none sm:p-0 sm:pt-1',
          )}
        >
          {onConfirm && (
            <Button
              size="lg"
              variant="primary"
              disabled={!canConfirm}
              loading={confirming}
              onClick={onConfirm}
              className="flex-1"
              iconLeft={<Check className="w-4 h-4" />}
            >
              {isConfirmedHold ? 'Hold Active' : 'Confirm and hold slot'}
            </Button>
          )}
          {onEdit && (
            <Button
              size="lg"
              variant="outline"
              onClick={onEdit}
              iconLeft={<Pencil className="w-3.5 h-3.5" />}
            >
              Filters
            </Button>
          )}
        </div>
      )}
    </div>
  );
});
