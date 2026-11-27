import { Clock, Lock, Sparkles, Stethoscope } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Skeleton } from '@/components/ui/Skeleton';
import { cn } from '@/lib/cn';
import { formatMoney, formatTimeOnly } from '@/lib/format';
import type { SlotItem } from '@/types/api';

interface SlotPickerProps {
  slots: SlotItem[];
  loading: boolean;
  onHoldSlot: (slot: SlotItem) => void;
  onExploreAlternatives?: () => void;
  holdingToken?: string | null;
  selectedSlotToken?: string | null;
  activeHoldSlotStart?: string | null;
}

export function SlotPicker({
  slots,
  loading,
  onHoldSlot,
  onExploreAlternatives,
  holdingToken,
  selectedSlotToken,
  activeHoldSlotStart,
}: SlotPickerProps) {
  if (loading) {
    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
        <Skeleton className="h-24" />
        <Skeleton className="h-24" />
        <Skeleton className="h-24" />
      </div>
    );
  }

  if (slots.length === 0) {
    return null;
  }

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between">
        <p className="text-xs font-medium text-ink-muted">
          Exact matching slots ({slots.length})
        </p>
        {onExploreAlternatives && (
          <Button
            size="sm"
            variant="ghost"
            onClick={onExploreAlternatives}
            iconLeft={<Sparkles className="w-3.5 h-3.5" />}
          >
            Show nearby options
          </Button>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
        {slots.map((slot) => {
          const isHolding = holdingToken === slot.slot_token;
          const isCurrentlyHeld = activeHoldSlotStart === slot.start_time;
          const isSelected = selectedSlotToken === slot.slot_token;
          return (
            <div
              key={slot.slot_token}
              className={cn(
                'rounded-[8px] border bg-surface p-3 flex flex-col justify-between gap-2.5 transition-colors',
                isCurrentlyHeld || isSelected
                  ? 'border-accent bg-accent-soft/35'
                  : 'border-border hover:border-border-strong',
              )}
            >
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1 font-mono text-xs font-semibold text-ink">
                    <Clock className="w-3 h-3 text-accent" />
                    {formatTimeOnly(slot.start_time, slot.timezone)} –{' '}
                    {formatTimeOnly(slot.end_time, slot.timezone)}
                  </span>
                  <span className="text-xs font-semibold text-ink">
                    {formatMoney(slot.fee_minor, slot.currency)}
                  </span>
                </div>
                <p className="text-[11px] text-ink-muted flex items-center gap-1 truncate">
                  <Stethoscope className="w-3 h-3 text-ink-subtle shrink-0" />
                  <span className="truncate">{slot.doctor_name}</span>
                </p>
              </div>

              <Button
                size="sm"
                variant={isCurrentlyHeld ? 'secondary' : 'primary'}
                loading={isHolding}
                disabled={isCurrentlyHeld}
                onClick={() => onHoldSlot(slot)}
                iconLeft={<Lock className="w-3 h-3" />}
              >
                {isCurrentlyHeld ? 'Held (15 min)' : 'Hold Slot'}
              </Button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
