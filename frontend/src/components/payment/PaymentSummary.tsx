import { CreditCard, Lock, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { formatDateTime, formatMoney } from '@/lib/format';
import type { HoldResponse, PaymentOrderResponse, SlotItem } from '@/types/api';

interface PaymentSummaryProps {
  slot?: SlotItem | null;
  hold?: HoldResponse | null;
  order?: PaymentOrderResponse | null;
  isIdentityVerified: boolean;
  creatingOrder: boolean;
  verifyingPayment: boolean;
  onCreateOrder: () => void;
  onVerifySandboxPayment: () => void;
  onOpenOtp: () => void;
}

export function PaymentSummary({
  slot,
  hold,
  order,
  isIdentityVerified,
  creatingOrder,
  verifyingPayment,
  onCreateOrder,
  onVerifySandboxPayment,
  onOpenOtp,
}: PaymentSummaryProps) {
  const feeMinor = order?.amount_minor ?? hold?.fee_minor ?? slot?.fee_minor ?? 0;
  const currency = order?.currency ?? hold?.currency ?? slot?.currency ?? 'INR';

  return (
    <div className="rounded-[12px] border border-border bg-surface p-5 space-y-3.5">
      <div className="flex items-start justify-between gap-3 border-b border-border pb-2.5">
        <div>
          <p className="text-[11px] font-medium text-ink-subtle">Payment Checkout</p>
          <h3 className="font-serif text-base font-semibold text-ink mt-0.5">
            {slot?.service_name || 'Appointment Payment'}
          </h3>
          {slot?.doctor_name && (
            <p className="text-xs text-ink-muted mt-0.5">with {slot.doctor_name}</p>
          )}
        </div>
        <Badge tone={isIdentityVerified ? 'success' : 'warning'} dot>
          {isIdentityVerified ? 'Identity Verified' : 'OTP Required'}
        </Badge>
      </div>

      {hold && (
        <div className="rounded-[6px] border border-border bg-canvas p-3 text-xs space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-ink-muted">Reserved Slot</span>
            <span className="font-medium text-ink">
              {formatDateTime(hold.start_time, slot?.timezone)}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-ink-muted">Hold Reference</span>
            <span className="font-mono text-ink">{hold.hold_id}</span>
          </div>
          <div className="flex items-center justify-between border-t border-border pt-1.5 mt-1.5">
            <span className="font-medium text-ink">Total Due</span>
            <span className="text-sm font-semibold text-accent">
              {formatMoney(feeMinor, currency)}
            </span>
          </div>
        </div>
      )}

      {!isIdentityVerified ? (
        <Button className="w-full" onClick={onOpenOtp} iconLeft={<ShieldCheck className="w-4 h-4" />}>
          Verify Mobile via OTP to Pay
        </Button>
      ) : !order ? (
        <Button
          className="w-full"
          loading={creatingOrder}
          onClick={onCreateOrder}
          iconLeft={<CreditCard className="w-4 h-4" />}
        >
          Create Razorpay Order ({formatMoney(feeMinor, currency)})
        </Button>
      ) : (
        <div className="space-y-2.5">
          <div className="rounded-[6px] border border-accent-border bg-accent-soft p-3 text-xs space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-ink-muted">Order ID</span>
              <span className="font-mono font-semibold text-ink">{order.order_id}</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-ink-muted">Receipt</span>
              <span className="font-mono text-ink">{order.receipt}</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-ink-muted">Gateway Key</span>
              <span className="font-mono text-ink">{order.key_id}</span>
            </div>
          </div>

          <Button
            className="w-full"
            size="lg"
            loading={verifyingPayment}
            onClick={onVerifySandboxPayment}
            iconLeft={<Lock className="w-4 h-4" />}
          >
            Pay &amp; Verify Checkout
          </Button>
          <p className="text-[11px] text-center text-ink-subtle">
            Verifies HMAC-SHA256 signature and atomically confirms your booking with the clinic.
          </p>
        </div>
      )}
    </div>
  );
}
