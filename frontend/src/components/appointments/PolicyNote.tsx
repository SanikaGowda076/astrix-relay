import { ShieldCheck } from 'lucide-react';

interface PolicyNoteProps {
  cutoffHours?: number;
  refundPercentage?: number;
  text?: string;
}

export function PolicyNote({
  cutoffHours = 24,
  refundPercentage = 100,
  text,
}: PolicyNoteProps) {
  return (
    <div className="rounded-[14px] border border-accent-border bg-[#DCEEF5]/80 backdrop-blur-[12px] p-3.5 flex items-start gap-2.5 text-xs text-ink shadow-sm">
      <ShieldCheck className="w-4 h-4 text-accent shrink-0 mt-0.5" />
      <div>
        <p className="font-semibold">Booking Policy Protection</p>
        <p className="mt-0.5 text-ink-muted leading-relaxed">
          {text ||
            `Free cancellation (${refundPercentage}% refund) up to ${cutoffHours} hours prior to appointment start time. Rescheduling is subject to slot availability and the policy snapshot locked at booking.`}
        </p>
      </div>
    </div>
  );
}
