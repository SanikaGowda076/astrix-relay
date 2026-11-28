import React, { useEffect, useState } from 'react';
import { AlertTriangle, Clock, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { useCountdown } from '@/hooks/useCountdown';
import { formatDurationSeconds } from '@/lib/format';
import { cn } from '@/lib/cn';
import type { HoldResponse } from '@/types/api';

interface ReservationTimerProps {
  hold: HoldResponse;
  onRelease?: () => void;
  releasing?: boolean;
}

export const ReservationTimer = React.memo(function ReservationTimer({
  hold,
  onRelease,
  releasing,
}: ReservationTimerProps) {
  const { secondsLeft, isExpired, isUrgent } = useCountdown(hold.expires_at);
  const [entered, setEntered] = useState(false);

  useEffect(() => {
    const id = window.requestAnimationFrame(() => setEntered(true));
    return () => window.cancelAnimationFrame(id);
  }, []);

  return (
    <div
      className={cn(
        'rounded-[14px] glass-surface px-4 py-3 flex flex-wrap items-center justify-between gap-3 transition-all duration-200 ease-out',
        entered ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-1',
        isExpired
          ? 'border-danger-border bg-danger-soft text-ink'
          : isUrgent
            ? 'border-warning-border bg-warning-soft text-ink'
            : 'border-accent-border bg-[#DCEEF5]/80 text-ink',
      )}
    >
      <div className="flex items-center gap-2.5">
        <div
          className={cn(
            'h-8 w-8 rounded-full border flex items-center justify-center shrink-0 bg-white/85',
            isExpired
              ? 'border-danger-border text-danger'
              : isUrgent
                ? 'border-warning-border text-warning'
                : 'border-accent-border text-accent',
          )}
        >
          {isExpired ? <AlertTriangle className="w-4 h-4" /> : <Clock className="w-4 h-4" />}
        </div>
        <div>
          <p className="text-xs font-semibold text-ink">
            {isExpired ? 'Temporary slot hold expired' : 'Temporary slot hold active'}
          </p>
          <p className="text-[11px] text-ink-muted">
            Hold <span className="font-mono text-ink">{hold.hold_id}</span>
          </p>
        </div>
      </div>

      <div className="flex items-center gap-3">
        <div className="text-right">
          <p className="text-[10px] uppercase tracking-wider text-ink-muted">Remaining</p>
          <p
            className={cn(
              'font-mono text-base font-semibold leading-none mt-0.5',
              isExpired ? 'text-danger' : isUrgent ? 'text-warning' : 'text-accent',
            )}
          >
            {isExpired ? '00:00' : formatDurationSeconds(secondsLeft)}
          </p>
        </div>

        {onRelease && !isExpired && (
          <Button
            size="sm"
            variant="outline"
            loading={releasing}
            onClick={onRelease}
            iconLeft={<Trash2 className="w-3.5 h-3.5" />}
          >
            Release
          </Button>
        )}
      </div>
    </div>
  );
});
