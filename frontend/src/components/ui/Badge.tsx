import React from 'react';
import { cn } from '@/lib/cn';

export type BadgeTone = 'neutral' | 'primary' | 'accent' | 'success' | 'warning' | 'danger';

export interface BadgeProps {
  children: React.ReactNode;
  tone?: BadgeTone;
  className?: string;
  dot?: boolean;
}

const toneClasses: Record<BadgeTone, string> = {
  neutral: 'bg-[#DCEEF5] text-ink-muted border-accent-border',
  primary: 'bg-[#DCEEF5] text-accent border-accent-border',
  accent: 'bg-[#DCEEF5] text-accent border-accent-border',
  success: 'bg-success-soft text-success border-success-border',
  warning: 'bg-warning-soft text-warning border-warning-border',
  danger: 'bg-danger-soft text-danger border-danger-border',
};

const dotClasses: Record<BadgeTone, string> = {
  neutral: 'bg-ink-subtle',
  primary: 'bg-accent',
  accent: 'bg-accent',
  success: 'bg-success',
  warning: 'bg-warning',
  danger: 'bg-danger',
};

export function Badge({ children, tone = 'neutral', className, dot = false }: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium leading-tight whitespace-nowrap',
        toneClasses[tone],
        className,
      )}
    >
      {dot && <span className={cn('h-1.5 w-1.5 rounded-full shrink-0', dotClasses[tone])} />}
      {children}
    </span>
  );
}

export function statusTone(status: string): BadgeTone {
  const s = status.toUpperCase();
  if (['CONFIRMED', 'SUCCEEDED', 'CAPTURED', 'RESOLVED', 'HEALTHY', 'COMPLETED'].includes(s)) {
    return 'success';
  }
  if (['HELD', 'RESCHEDULED', 'IDENTITY_VERIFIED', 'CONSENTED', 'OFFERED'].includes(s)) {
    return 'accent';
  }
  if (['PAYMENT_PENDING', 'BACKEND_CONFIRMING', 'PAID_UNCONFIRMED', 'PENDING', 'ATTEMPTED'].includes(s)) {
    return 'warning';
  }
  if (['CANCELLED', 'HOLD_EXPIRED', 'RECOVERY_REQUIRED', 'STAFF_REVIEW_REQUIRED', 'FAILED', 'OPEN', 'UNCERTAIN'].includes(s)) {
    return 'danger';
  }
  return 'neutral';
}
