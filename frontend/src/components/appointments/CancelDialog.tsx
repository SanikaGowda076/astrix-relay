import { useEffect, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Badge } from '@/components/ui/Badge';
import { Skeleton } from '@/components/ui/Skeleton';
import { PolicyNote } from '@/components/appointments/PolicyNote';
import { useCancelAppointmentMutation, useCancellationQuoteMutation } from '@/hooks/useAppointments';
import { formatMoney } from '@/lib/format';
import type { CancellationQuoteResponse } from '@/types/api';

interface CancelDialogProps {
  open: boolean;
  onClose: () => void;
  appointmentPublicId: string;
  onCancelled: () => Promise<void> | void;
}

export function CancelDialog({
  open,
  onClose,
  appointmentPublicId,
  onCancelled,
}: CancelDialogProps) {
  const [quote, setQuote] = useState<CancellationQuoteResponse | null>(null);
  const [reason, setReason] = useState('Patient requested cancellation');
  const [error, setError] = useState<string | null>(null);

  const quoteMutation = useCancellationQuoteMutation(appointmentPublicId);
  const cancelMutation = useCancelAppointmentMutation(appointmentPublicId);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setQuote(null);
    quoteMutation
      .mutateAsync()
      .then(setQuote)
      .catch((err) =>
        setError(err instanceof Error ? err.message : 'Unable to fetch cancellation quote.'),
      );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, appointmentPublicId]);

  const handleConfirmCancel = async () => {
    setError(null);
    try {
      await cancelMutation.mutateAsync(reason);
      await onCancelled();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Cancellation failed.');
    }
  };

  const retainedFeeMinor = quote
    ? Math.max(0, quote.original_fee_minor - quote.refund_amount_minor)
    : 0;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Cancel Appointment"
      subtitle="Review the policy quote and any cancellation fee before confirming."
      size="sm"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Keep Appointment
          </Button>
          <Button
            variant="danger"
            disabled={quoteMutation.isPending || !quote}
            loading={cancelMutation.isPending}
            onClick={handleConfirmCancel}
          >
            Confirm Cancellation
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <PolicyNote />

        {quoteMutation.isPending ? (
          <Skeleton className="h-28 w-full" />
        ) : quote ? (
          <div className="rounded-[14px] border border-divider bg-white/55 p-3.5 space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-ink-muted">Refund Eligibility</span>
              <Badge tone={quote.eligible_for_refund ? 'success' : 'warning'} dot>
                {quote.eligible_for_refund ? 'Refund Eligible' : 'Non-Refundable Window'}
              </Badge>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-ink-muted">Original Fee Paid</span>
              <span className="font-medium text-ink">
                {formatMoney(quote.original_fee_minor, quote.currency)}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-ink-muted">Cancellation Fee Retained</span>
              <span className="font-medium text-ink">
                {formatMoney(retainedFeeMinor, quote.currency)}
              </span>
            </div>
            <div className="flex items-center justify-between border-t border-divider pt-2">
              <span className="font-semibold text-ink">Refund Amount</span>
              <span className="font-semibold text-success">
                {formatMoney(quote.refund_amount_minor, quote.currency)}
              </span>
            </div>
            <p className="text-ink-muted pt-1 border-t border-divider leading-relaxed">
              {quote.explanation}
            </p>
          </div>
        ) : null}

        <div className="rounded-[14px] border border-warning-border bg-warning-soft p-3 flex items-start gap-2 text-xs text-ink">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-warning" />
          <span className="text-ink-muted">
            Confirming releases your reserved clinic slot immediately and initiates any eligible
            refund.
          </span>
        </div>

        <Input
          label="Cancellation Reason"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
        />

        {error && (
          <p
            role="alert"
            className="rounded-[14px] border border-danger-border bg-danger-soft px-3 py-2 text-xs text-danger"
          >
            {error}
          </p>
        )}
      </div>
    </Modal>
  );
}
