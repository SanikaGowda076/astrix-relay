import { AlertCircle, CheckCircle2, Clock, RefreshCw } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { cn } from '@/lib/cn';
import { formatMoney } from '@/lib/format';
import type { PaymentStatusResponse } from '@/types/api';

type VisualPhase = 'pending' | 'success' | 'failed';

function derivePhase(paymentStatus: PaymentStatusResponse): VisualPhase {
  const pay = paymentStatus.status.toUpperCase();
  const ses = paymentStatus.session_state.toUpperCase();

  if (
    pay === 'FAILED' ||
    pay === 'UNKNOWN' ||
    ['RECOVERY_REQUIRED', 'PAID_UNCONFIRMED', 'STAFF_REVIEW_REQUIRED', 'HOLD_EXPIRED'].includes(ses)
  ) {
    return 'failed';
  }
  if (pay === 'CAPTURED' && ses === 'CONFIRMED') {
    return 'success';
  }
  if (pay === 'CAPTURED') {
    return 'success';
  }
  return 'pending';
}

interface PaymentStatusProps {
  paymentStatus: PaymentStatusResponse | null;
  errorMessage?: string | null;
  loading?: boolean;
  onRefresh?: () => void;
}

export function PaymentStatus({
  paymentStatus,
  errorMessage,
  loading,
  onRefresh,
}: PaymentStatusProps) {
  if (!paymentStatus && !errorMessage) return null;

  const phase: VisualPhase = errorMessage
    ? 'failed'
    : paymentStatus
      ? derivePhase(paymentStatus)
      : 'pending';

  const containerTone: Record<VisualPhase, string> = {
    pending: 'border-warning-border bg-warning-soft/45',
    success: 'border-success-border bg-success-soft/45',
    failed: 'border-danger-border bg-danger-soft/45',
  };

  const badgeTone = phase === 'success' ? 'success' : phase === 'failed' ? 'danger' : 'warning';
  const phaseLabel =
    phase === 'success' ? 'Payment Verified' : phase === 'failed' ? 'Action / Recovery Needed' : 'Payment Pending';

  return (
    <div className={cn('rounded-[14px] glass-surface p-5 space-y-3', containerTone[phase])}>
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          {phase === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-success shrink-0" />
          ) : phase === 'failed' ? (
            <AlertCircle className="w-4 h-4 text-danger shrink-0" />
          ) : (
            <Clock className="w-4 h-4 text-warning shrink-0" />
          )}
          <span className="text-xs font-semibold text-ink">{phaseLabel}</span>
        </div>

        <div className="flex items-center gap-2">
          {paymentStatus && (
            <Badge tone={badgeTone} dot>
              {paymentStatus.status}
            </Badge>
          )}
          {onRefresh && (
            <Button
              size="sm"
              variant="outline"
              loading={loading}
              onClick={onRefresh}
              iconLeft={<RefreshCw className="w-3.5 h-3.5" />}
            >
              Sync
            </Button>
          )}
        </div>
      </div>

      {paymentStatus && (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs bg-white/75 rounded-[14px] p-3 border border-divider">
          <div>
            <span className="text-ink-subtle block text-[11px]">Session State</span>
            <span className="font-mono font-medium text-ink">{paymentStatus.session_state}</span>
          </div>
          {paymentStatus.payment_id && (
            <div>
              <span className="text-ink-subtle block text-[11px]">Payment ID</span>
              <span className="font-mono font-medium text-ink">{paymentStatus.payment_id}</span>
            </div>
          )}
          {paymentStatus.amount_minor !== undefined && (
            <div>
              <span className="text-ink-subtle block text-[11px]">Amount</span>
              <span className="font-semibold text-ink">
                {formatMoney(paymentStatus.amount_minor, paymentStatus.currency || 'INR')}
              </span>
            </div>
          )}
        </div>
      )}

      {errorMessage && (
        <p className="rounded-[14px] border border-danger-border bg-white/80 px-3 py-2 text-xs text-danger">
          {errorMessage}
        </p>
      )}

      {phase === 'failed' && !errorMessage && (
        <p className="text-xs text-ink-muted leading-relaxed">
          Astrix Relay does not invent confirmations when a slot expires or a clinic connector times
          out. Your payment record is preserved and escalated for recovery or staff review.
        </p>
      )}
    </div>
  );
}
