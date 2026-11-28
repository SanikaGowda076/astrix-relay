import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Calendar,
  Check,
  ChevronDown,
  ChevronRight,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Skeleton } from '@/components/ui/Skeleton';
import { cn } from '@/lib/cn';
import { formatMoney, formatTimeOnly, toLocalDateInputValue } from '@/lib/format';
import type { FlexMapAlternative, SlotItem, TimeWindow } from '@/types/api';

interface FlexMapGridProps {
  targetDate: string;
  preferredWindow?: TimeWindow | null;
  slots: SlotItem[];
  alternatives: FlexMapAlternative[];
  hasSearched?: boolean;
  loading: boolean;
  holdingToken?: string | null;
  selectedSlotToken?: string | null;
  error?: string | null;
  onSelectSlot: (slot: SlotItem, alt?: FlexMapAlternative) => void;
  onSelectDate?: (dateIso: string) => void;
  onExploreAlternatives?: () => void;
  filtersOpen?: boolean;
  onToggleFilters?: () => void;
  filtersContent?: React.ReactNode;
}

const TIME_BANDS = [
  { id: 'morning', label: 'Morning', startHour: 0, endHour: 12 },
  { id: 'afternoon', label: 'Afternoon', startHour: 12, endHour: 17 },
  { id: 'evening', label: 'Evening', startHour: 17, endHour: 24 },
] as const;

const WEEKDAY_FMT = new Intl.DateTimeFormat('en-IN', { weekday: 'short' });
const DAY_LABEL_FMT = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short' });
const hourFmtCache = new Map<string, Intl.DateTimeFormat>();
const dayIsoFmtCache = new Map<string, Intl.DateTimeFormat>();

function getHourFormatter(timeZone?: string): Intl.DateTimeFormat {
  const key = timeZone || '__local__';
  let fmt = hourFmtCache.get(key);
  if (!fmt) {
    fmt = new Intl.DateTimeFormat('en-GB', {
      hour: '2-digit',
      hour12: false,
      timeZone: timeZone || undefined,
    });
    hourFmtCache.set(key, fmt);
  }
  return fmt;
}

function getDayIsoFormatter(timeZone?: string): Intl.DateTimeFormat {
  const key = timeZone || '__local__';
  let fmt = dayIsoFmtCache.get(key);
  if (!fmt) {
    fmt = new Intl.DateTimeFormat('en-CA', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      timeZone: timeZone || undefined,
    });
    dayIsoFmtCache.set(key, fmt);
  }
  return fmt;
}

function addDaysIso(baseDate: string, days: number): string {
  const d = new Date(`${baseDate}T00:00:00`);
  if (Number.isNaN(d.getTime())) return baseDate;
  d.setDate(d.getDate() + days);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function formatDayTabLabel(isoDate: string): string {
  const d = new Date(`${isoDate}T00:00:00`);
  if (Number.isNaN(d.getTime())) return isoDate;
  return `${WEEKDAY_FMT.format(d)} ${DAY_LABEL_FMT.format(d)}`;
}

function getSlotHour(iso: string, timeZone?: string): number {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 9;
  try {
    const parts = getHourFormatter(timeZone).formatToParts(d);
    const hourPart = parts.find((p) => p.type === 'hour')?.value;
    return hourPart ? Number(hourPart) : d.getHours();
  } catch {
    return d.getHours();
  }
}

function getSlotDayIso(iso: string, timeZone?: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 10);
  try {
    const parts = getDayIsoFormatter(timeZone).formatToParts(d);
    const y = parts.find((p) => p.type === 'year')?.value;
    const m = parts.find((p) => p.type === 'month')?.value;
    const day = parts.find((p) => p.type === 'day')?.value;
    if (y && m && day) return `${y}-${m}-${day}`;
  } catch {
    // fallback
  }
  return iso.slice(0, 10);
}

function getPreferredWindowName(win?: TimeWindow | null): 'morning' | 'afternoon' | 'evening' | null {
  if (!win?.start_local) return null;
  const h = Number(win.start_local.split(':')[0]);
  if (Number.isNaN(h)) return null;
  if (h < 12) return 'morning';
  if (h < 17) return 'afternoon';
  return 'evening';
}

interface DayEntry {
  slot: SlotItem;
  alt?: FlexMapAlternative;
  bandId: 'morning' | 'afternoon' | 'evening';
}

export const FlexMapGrid = React.memo(function FlexMapGrid({
  targetDate,
  preferredWindow,
  slots,
  alternatives,
  hasSearched = false,
  loading,
  holdingToken,
  selectedSlotToken,
  error,
  onSelectSlot,
  onSelectDate,
  onExploreAlternatives,
  filtersOpen = false,
  onToggleFilters,
  filtersContent,
}: FlexMapGridProps) {
  const [datePickerOpen, setDatePickerOpen] = useState(false);
  const [selectedDayTab, setSelectedDayTab] = useState<string>(targetDate);
  const dateInputRef = useRef<HTMLInputElement | null>(null);
  const todayIso = useMemo(() => toLocalDateInputValue(0), []);
  const tomorrowIso = useMemo(() => toLocalDateInputValue(1), []);

  const entriesByDay = useMemo(() => {
    const map = new Map<string, DayEntry[]>();
    const seenTokens = new Set<string>();

    const pushItem = (slot: SlotItem, alt?: FlexMapAlternative) => {
      if (seenTokens.has(slot.slot_token)) return;
      seenTokens.add(slot.slot_token);
      const day = getSlotDayIso(slot.start_time, slot.timezone);
      const hour = getSlotHour(slot.start_time, slot.timezone);
      const band =
        TIME_BANDS.find((b) => hour >= b.startHour && hour < b.endHour) || TIME_BANDS[0];
      const list = map.get(day) || [];
      list.push({ slot, alt, bandId: band.id });
      map.set(day, list);
    };

    slots.forEach((slot) => pushItem(slot));
    alternatives.forEach((alt) => pushItem(alt.matching_slot, alt));

    for (const [day, list] of map.entries()) {
      list.sort(
        (a, b) => new Date(a.slot.start_time).getTime() - new Date(b.slot.start_time).getTime(),
      );
      map.set(day, list);
    }
    return map;
  }, [slots, alternatives]);

  const dayColumns = useMemo(() => {
    const base = targetDate || todayIso;
    const set = new Set<string>([base, addDaysIso(base, 1), addDaysIso(base, 2)]);
    for (const day of entriesByDay.keys()) set.add(day);
    return Array.from(set).sort().slice(0, 4);
  }, [targetDate, todayIso, entriesByDay]);

  useEffect(() => {
    const targetEntries = entriesByDay.get(targetDate);
    if (targetEntries && targetEntries.length > 0) {
      setSelectedDayTab(targetDate);
      return;
    }
    const firstWithSlots = dayColumns.find((d) => (entriesByDay.get(d)?.length || 0) > 0);
    setSelectedDayTab(firstWithSlots || targetDate);
  }, [targetDate, dayColumns, entriesByDay]);

  const activeDay = dayColumns.includes(selectedDayTab) ? selectedDayTab : targetDate;
  const activeDayEntries = useMemo(
    () => entriesByDay.get(activeDay) || [],
    [entriesByDay, activeDay],
  );

  const groupedBands = useMemo(() => {
    return TIME_BANDS.map((band) => ({
      ...band,
      entries: activeDayEntries.filter((entry) => entry.bandId === band.id),
    })).filter((g) => g.entries.length > 0);
  }, [activeDayEntries]);

  const sharedMeta = useMemo(() => {
    if (activeDayEntries.length === 0) {
      return { sameDoctor: false, samePrice: false, doctorName: '', priceLabel: '' };
    }
    const doctors = new Set(activeDayEntries.map((e) => e.slot.doctor_name));
    const prices = new Set(
      activeDayEntries.map((e) => formatMoney(e.slot.fee_minor, e.slot.currency)),
    );
    return {
      sameDoctor: doctors.size === 1,
      samePrice: prices.size === 1,
      doctorName: doctors.size === 1 ? Array.from(doctors)[0] : '',
      priceLabel: prices.size === 1 ? Array.from(prices)[0] : '',
    };
  }, [activeDayEntries]);

  const preferredBand = getPreferredWindowName(preferredWindow);

  const resultSummaryLine = useMemo(() => {
    if (activeDayEntries.length === 0) return '';
    const requestedDayLabel = formatDayTabLabel(targetDate);
    const activeDayLabel = formatDayTabLabel(activeDay);

    if (slots.length === 0 && alternatives.length > 0) {
      return preferredBand
        ? `No ${preferredBand} times on ${requestedDayLabel}. Here are the closest available times.`
        : `No exact times on ${requestedDayLabel}. Here are the closest available times.`;
    }

    if (preferredBand) {
      const hasRequestedBand = activeDayEntries.some((e) => e.bandId === preferredBand);
      if (!hasRequestedBand) {
        return `No ${preferredBand} times on ${requestedDayLabel}. Here are the closest available times.`;
      }
    }

    return `${activeDayEntries.length} ${
      activeDayEntries.length === 1 ? 'time' : 'times'
    } available on ${activeDayLabel}.`;
  }, [activeDayEntries, activeDay, targetDate, slots.length, alternatives.length, preferredBand]);

  const displayedDateForChips =
    activeDayEntries.length > 0 ? activeDay : targetDate;
  const isCustomDate =
    displayedDateForChips !== todayIso && displayedDateForChips !== tomorrowIso;

  const quickDateChips = onSelectDate && (
    <div className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        disabled={loading}
        onClick={() => {
          setDatePickerOpen(false);
          onSelectDate(todayIso);
        }}
        className={cn(
          'min-h-[34px] rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors',
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent',
          displayedDateForChips === todayIso
            ? 'btn-primary-gradient border-transparent text-white shadow-sm'
            : 'border-accent-border bg-white/75 text-ink hover:bg-white',
        )}
      >
        Today
      </button>

      <button
        type="button"
        disabled={loading}
        onClick={() => {
          setDatePickerOpen(false);
          onSelectDate(tomorrowIso);
        }}
        className={cn(
          'min-h-[34px] rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors',
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent',
          displayedDateForChips === tomorrowIso
            ? 'btn-primary-gradient border-transparent text-white shadow-sm'
            : 'border-accent-border bg-white/75 text-ink hover:bg-white',
        )}
      >
        Tomorrow
      </button>

      <button
        type="button"
        disabled={loading}
        onClick={() => {
          setDatePickerOpen((prev) => !prev);
          window.requestAnimationFrame(() => {
            dateInputRef.current?.focus();
          });
        }}
        className={cn(
          'min-h-[34px] inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors',
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent',
          datePickerOpen || isCustomDate
            ? 'btn-primary-gradient border-transparent text-white shadow-sm'
            : 'border-accent-border bg-white/75 text-ink hover:bg-white',
        )}
      >
        <Calendar className="w-3.5 h-3.5 shrink-0" />
        <span>{isCustomDate ? formatDayTabLabel(displayedDateForChips) : 'Pick a date'}</span>
      </button>

      {(datePickerOpen || isCustomDate) && (
        <input
          ref={dateInputRef}
          type="date"
          aria-label="Choose appointment date"
          value={targetDate}
          onChange={(e) => {
            if (e.target.value) onSelectDate(e.target.value);
          }}
          className="h-[34px] rounded-[14px] glass-input px-2.5 text-xs text-ink focus:outline-none focus:border-accent"
        />
      )}
    </div>
  );

  const hasAnyResults = entriesByDay.size > 0;

  return (
    <div className="rounded-[14px] glass-surface p-5 space-y-4 lg:min-h-[520px] flex flex-col transition-all duration-200">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-serif text-base font-semibold text-ink">Available times</h2>
          <p className="text-xs text-ink-muted">Pick a time that works for you.</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onToggleFilters && (
            <Button
              size="sm"
              variant="outline"
              onClick={onToggleFilters}
              aria-expanded={filtersOpen}
              iconLeft={<SlidersHorizontal className="w-3.5 h-3.5" />}
              iconRight={
                filtersOpen ? (
                  <ChevronDown className="w-3.5 h-3.5" />
                ) : (
                  <ChevronRight className="w-3.5 h-3.5" />
                )
              }
            >
              Filters
            </Button>
          )}
          {onExploreAlternatives && (
            <Button
              size="sm"
              variant="outline"
              onClick={onExploreAlternatives}
              iconLeft={<Sparkles className="w-3.5 h-3.5" />}
            >
              Show nearby options
            </Button>
          )}
        </div>
      </div>

      {quickDateChips}

      {filtersOpen && filtersContent && (
        <div className="rounded-[14px] border border-divider bg-white/55 p-3.5 space-y-3 transition-all duration-200">
          {filtersContent}
        </div>
      )}

      {error && (
        <div className="rounded-[14px] border border-danger-border bg-danger-soft px-3 py-2 text-xs text-danger">
          {error}
        </div>
      )}

      {loading ? (
        <div className="space-y-3 pt-1 flex-1">
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
        </div>
      ) : !hasSearched && !hasAnyResults ? (
        <div className="rounded-[14px] border border-dashed border-accent-border bg-white/45 px-4 py-10 text-center space-y-2 flex-1 flex flex-col items-center justify-center">
          <Calendar className="w-5 h-5 text-accent mx-auto" />
          <p className="text-xs font-medium text-ink-muted">
            Ask in chat or pick a date to see open times.
          </p>
        </div>
      ) : !hasAnyResults ? (
        <div className="rounded-[14px] border border-dashed border-accent-border bg-white/45 px-4 py-10 text-center space-y-2 flex-1 flex flex-col items-center justify-center">
          <Calendar className="w-5 h-5 text-ink-subtle mx-auto" />
          <p className="text-xs font-medium text-ink-muted">
            No open times found. Try another date.
          </p>
        </div>
      ) : (
        <div className="space-y-4 flex-1 flex flex-col">
          {/* Equal-width scrollable day tabs */}
          <div
            role="tablist"
            aria-label="Available dates"
            className="flex items-stretch gap-2 overflow-x-auto pb-1 scrollbar-thin"
          >
            {dayColumns.map((day) => {
              const dayEntries = entriesByDay.get(day) || [];
              const hasSlots = dayEntries.length > 0;
              const isSelected = day === activeDay;
              const hasOnlyAlts = hasSlots && dayEntries.every((e) => Boolean(e.alt));
              const isNextDay = day === addDaysIso(targetDate, 1);

              return (
                <button
                  key={day}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  disabled={!hasSlots}
                  onClick={() => setSelectedDayTab(day)}
                  className={cn(
                    'flex-1 min-w-[104px] rounded-[14px] border px-3 py-2 text-left transition-colors',
                    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent',
                    !hasSlots
                      ? 'border-divider bg-white/40 text-ink-subtle opacity-65 cursor-not-allowed'
                      : isSelected
                        ? 'border-accent bg-[#DCEEF5] text-accent shadow-sm'
                        : 'border-border bg-white/75 text-ink hover:bg-white',
                  )}
                >
                  <span className="block text-xs font-semibold whitespace-nowrap">
                    {formatDayTabLabel(day)}
                  </span>
                  <span className="block text-[11px] text-ink-subtle mt-0.5 whitespace-nowrap">
                    {!hasSlots
                      ? 'No times'
                      : hasOnlyAlts
                        ? isNextDay
                          ? 'Next day'
                          : 'Nearby day'
                        : `${dayEntries.length} ${dayEntries.length === 1 ? 'time' : 'times'}`}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Result summary & shared doctor/price line */}
          <div className="space-y-1">
            {resultSummaryLine && (
              <p className="text-xs text-ink-muted">{resultSummaryLine}</p>
            )}
            {(sharedMeta.sameDoctor || sharedMeta.samePrice) && (
              <p className="text-xs font-medium text-ink">
                {[
                  sharedMeta.sameDoctor ? sharedMeta.doctorName : null,
                  sharedMeta.samePrice ? sharedMeta.priceLabel : null,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
            )}
          </div>

          {/* Grouped Morning / Afternoon / Evening time chips */}
          <div className="space-y-4">
            {groupedBands.map((band) => (
              <div key={band.id} className="space-y-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-ink-subtle">
                  {band.label}
                </h3>

                <div className="grid grid-cols-3 sm:flex sm:flex-wrap gap-2">
                  {band.entries.map(({ slot, alt }) => {
                    const selected = selectedSlotToken === slot.slot_token;
                    const holding = holdingToken === slot.slot_token;
                    const showDoctorInChip = !sharedMeta.sameDoctor;
                    const showPriceInChip = !sharedMeta.samePrice;
                    const showAltHint = Boolean(alt);
                    const hasSecondary = showDoctorInChip || showPriceInChip || showAltHint;
                    const altLabel =
                      alt?.type === 'alternative_doctor'
                        ? 'Alt doctor'
                        : getSlotDayIso(slot.start_time, slot.timezone) ===
                            addDaysIso(targetDate, 1)
                          ? 'Next day'
                          : 'Nearby day';

                    return (
                      <button
                        key={slot.slot_token}
                        type="button"
                        disabled={holding}
                        onClick={() => onSelectSlot(slot, alt)}
                        className={cn(
                          'min-h-[38px] rounded-[14px] border px-3 py-2 text-left transition-colors',
                          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent',
                          selected
                            ? 'btn-primary-gradient border-transparent text-white shadow-sm'
                            : 'glass-input text-ink hover:border-accent hover:bg-white',
                        )}
                      >
                        <div className="flex items-center justify-between gap-1.5">
                          <span className="font-sans text-xs sm:text-sm font-medium whitespace-nowrap">
                            {formatTimeOnly(slot.start_time, slot.timezone).toLowerCase()}
                          </span>
                          {selected && <Check className="w-3.5 h-3.5 shrink-0" />}
                        </div>

                        {hasSecondary && (
                          <span
                            className={cn(
                              'block text-[11px] truncate mt-0.5',
                              selected ? 'text-white/90' : 'text-ink-muted',
                            )}
                          >
                            {[
                              showAltHint ? altLabel : null,
                              showDoctorInChip ? slot.doctor_name : null,
                              showPriceInChip ? formatMoney(slot.fee_minor, slot.currency) : null,
                            ]
                              .filter(Boolean)
                              .join(' · ')}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
});
