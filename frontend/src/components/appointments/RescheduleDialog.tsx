import { useEffect, useState } from 'react';
import { ArrowRight, Calendar } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Badge } from '@/components/ui/Badge';
import { SlotPicker } from '@/components/booking/SlotPicker';
import { PolicyNote } from '@/components/appointments/PolicyNote';
import { bookingSessionsApi } from '@/api/bookingSessions';
import { availabilityApi } from '@/api/availability';
import { FEATURED_CLINIC_SLUGS } from '@/api/clinics';
import { useClinicServicesQuery } from '@/hooks/useClinics';
import { useRescheduleMutation, useRescheduleQuoteMutation } from '@/hooks/useAppointments';
import { formatDateTime, formatMoney, toLocalDateInputValue } from '@/lib/format';
import type { RescheduleQuoteResponse, SlotItem } from '@/types/api';

interface RescheduleDialogProps {
  open: boolean;
  onClose: () => void;
  appointmentPublicId: string;
  serviceName: string;
  onRescheduled: () => Promise<void> | void;
}

export function RescheduleDialog({
  open,
  onClose,
  appointmentPublicId,
  serviceName,
  onRescheduled,
}: RescheduleDialogProps) {
  const [clinicSlug, setClinicSlug] = useState<string>(FEATURED_CLINIC_SLUGS[0]);
  const [targetDate, setTargetDate] = useState<string>(() => toLocalDateInputValue(2));
  const [selectedServiceId, setSelectedServiceId] = useState<string>('');
  const [slots, setSlots] = useState<SlotItem[]>([]);
  const [selectedSlot, setSelectedSlot] = useState<SlotItem | null>(null);
  const [quote, setQuote] = useState<RescheduleQuoteResponse | null>(null);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const servicesQuery = useClinicServicesQuery(open ? clinicSlug : undefined);
  const services = servicesQuery.data || [];

  const quoteMutation = useRescheduleQuoteMutation(appointmentPublicId);
  const rescheduleMutation = useRescheduleMutation(appointmentPublicId);

  useEffect(() => {
    if (!open || services.length === 0) return;
    const match =
      services.find((s) => s.name.toLowerCase() === serviceName.toLowerCase()) || services[0];
    if (match) setSelectedServiceId(match.id);
  }, [open, services, serviceName]);

  const handleFindSlots = async () => {
    if (!selectedServiceId) return;
    setLoadingSlots(true);
    setError(null);
    setSelectedSlot(null);
    setQuote(null);
    try {
      const ses = await bookingSessionsApi.create({ clinic_slug: clinicSlug, channel: 'web_widget' });
      const res = await availabilityApi.search(ses.id, {
        service_id: selectedServiceId,
        date: targetDate,
      });
      setSlots(res.slots);
      if (res.slots.length === 0) {
        setError('No open slots found on that date. Try another date.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to search live availability.');
    } finally {
      setLoadingSlots(false);
    }
  };

  const handleSelectSlot = async (slot: SlotItem) => {
    setSelectedSlot(slot);
    setError(null);
    try {
      const q = await quoteMutation.mutateAsync(slot.slot_token);
      setQuote(q);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to calculate reschedule quote.');
    }
  };

  const handleConfirmReschedule = async () => {
    if (!selectedSlot || !quote) return;
    setError(null);
    try {
      await rescheduleMutation.mutateAsync(selectedSlot.slot_token);
      await onRescheduled();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to reschedule appointment.');
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Reschedule Appointment"
      subtitle={`Select a new slot and review the policy quote for ${appointmentPublicId}`}
      size="lg"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Keep Current Slot
          </Button>
          <Button
            disabled={!selectedSlot || !quote || quoteMutation.isPending}
            loading={rescheduleMutation.isPending}
            onClick={handleConfirmReschedule}
          >
            Confirm Reschedule
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <PolicyNote />

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
          <div className="space-y-1">
            <label className="block text-xs font-medium text-ink">Clinic</label>
            <select
              value={clinicSlug}
              onChange={(e) => setClinicSlug(e.target.value)}
              className="w-full h-9 rounded-[6px] border border-border-strong bg-surface px-2.5 text-sm text-ink focus:outline-none focus:border-accent"
            >
              <option value="smilecare-dental">SmileCare Dental</option>
              <option value="harbour-family">Harbour Family Clinic</option>
            </select>
          </div>
          <div className="space-y-1">
            <label className="block text-xs font-medium text-ink">Service</label>
            <select
              value={selectedServiceId}
              onChange={(e) => setSelectedServiceId(e.target.value)}
              className="w-full h-9 rounded-[6px] border border-border-strong bg-surface px-2.5 text-sm text-ink focus:outline-none focus:border-accent"
            >
              {services.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
          <Input
            type="date"
            label="New Date"
            value={targetDate}
            onChange={(e) => setTargetDate(e.target.value)}
          />
        </div>

        <div className="flex justify-end">
          <Button
            size="sm"
            variant="secondary"
            loading={loadingSlots}
            onClick={handleFindSlots}
            iconLeft={<Calendar className="w-3.5 h-3.5" />}
          >
            Search Live Slots
          </Button>
        </div>

        <SlotPicker
          slots={slots}
          loading={loadingSlots}
          selectedSlotToken={selectedSlot?.slot_token}
          holdingToken={quoteMutation.isPending ? selectedSlot?.slot_token : null}
          onHoldSlot={handleSelectSlot}
        />

        {quote && (
          <div className="rounded-[8px] border border-accent-border bg-accent-soft p-3.5 text-xs space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-ink">Reschedule Fee &amp; Time Quote</span>
              <Badge tone={quote.fee_difference_minor === 0 ? 'success' : 'warning'}>
                {quote.fee_difference_minor === 0
                  ? 'No Fee Change'
                  : `Fee Difference: ${formatMoney(quote.fee_difference_minor, quote.currency)}`}
              </Badge>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-ink-muted">
              <span>{formatDateTime(quote.current_start)}</span>
              <ArrowRight className="w-3.5 h-3.5 text-accent" />
              <span className="font-semibold text-ink">{formatDateTime(quote.new_start)}</span>
            </div>
          </div>
        )}

        {error && (
          <p
            role="alert"
            className="rounded-[6px] border border-danger-border bg-danger-soft px-3 py-2 text-xs text-danger"
          >
            {error}
          </p>
        )}
      </div>
    </Modal>
  );
}
