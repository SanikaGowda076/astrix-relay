import React from 'react';
import { Check } from 'lucide-react';
import { cn } from '@/lib/cn';
import type { BookingSessionState } from '@/types/api';

const STEPS = [
  { key: 'request', label: 'Request' },
  { key: 'slot', label: 'Slot' },
  { key: 'verify', label: 'Verify' },
  { key: 'pay', label: 'Pay' },
  { key: 'confirmed', label: 'Confirmed' },
] as const;

function getStepIndex(
  state?: BookingSessionState,
  isConsentGiven?: boolean,
  isIdentityVerified?: boolean,
  hasHold?: boolean,
): number {
  if (state === 'CONFIRMED') return 4;
  if (
    state === 'PAYMENT_PENDING' ||
    state === 'PAID_UNCONFIRMED' ||
    state === 'BACKEND_CONFIRMING' ||
    state === 'IDENTITY_VERIFIED' ||
    isIdentityVerified
  ) {
    return 3;
  }
  if (state === 'HELD' || hasHold) return 2;
  if (state === 'CONSENTED' || state === 'OPTIONS_PRESENTED' || isConsentGiven) return 1;
  return 0;
}

export interface StepRailProps {
  state?: BookingSessionState;
  isConsentGiven?: boolean;
  isIdentityVerified?: boolean;
  hasHold?: boolean;
}

export const StepRail = React.memo(function StepRail({
  state,
  isConsentGiven,
  isIdentityVerified,
  hasHold,
}: StepRailProps) {
  const currentIdx = getStepIndex(state, isConsentGiven, isIdentityVerified, hasHold);

  return (
    <nav
      aria-label="Booking progress"
      className="rounded-[12px] border border-border bg-surface px-4 py-2"
    >
      <ol className="flex items-center justify-between gap-2 overflow-x-auto scrollbar-thin">
        {STEPS.map((step, idx) => {
          const done = idx < currentIdx || state === 'CONFIRMED';
          const active = idx === currentIdx && state !== 'CONFIRMED';
          return (
            <li
              key={step.key}
              className={cn(
                'flex items-center gap-2 shrink-0',
                idx < STEPS.length - 1 && 'flex-1 min-w-fit',
              )}
            >
              <div className="flex items-center gap-1.5 shrink-0">
                <span
                  className={cn(
                    'flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-semibold border transition-colors',
                    done
                      ? 'bg-accent-soft border-accent text-accent'
                      : active
                        ? 'bg-accent border-accent text-white'
                        : 'bg-canvas border-border text-ink-subtle',
                  )}
                >
                  {done ? <Check className="w-3 h-3" /> : idx + 1}
                </span>
                <span
                  className={cn(
                    'text-xs whitespace-nowrap',
                    active
                      ? 'text-accent font-semibold'
                      : done
                        ? 'text-ink font-medium'
                        : 'text-ink-subtle font-medium',
                  )}
                >
                  {step.label}
                </span>
              </div>
              {idx < STEPS.length - 1 && (
                <div
                  aria-hidden="true"
                  className={cn(
                    'hidden sm:block h-px flex-1 min-w-[16px]',
                    done ? 'bg-accent-border' : 'bg-border',
                  )}
                />
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
});
