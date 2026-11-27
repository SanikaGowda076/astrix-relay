import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  AlertOctagon,
  CalendarSearch,
  Loader2,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { PublicLayout } from '@/components/layout/PublicLayout';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Skeleton } from '@/components/ui/Skeleton';
import { useToast } from '@/components/ui/Toast';
import { StepRail } from '@/components/booking/StepRail';
import { ChatPanel } from '@/components/booking/ChatPanel';
import type { ChatMessageItem } from '@/components/booking/MessageBubble';
import type { ToolTraceItem } from '@/components/booking/ToolCallTrace';
import { PactCard, type BookingPactState } from '@/components/booking/PactCard';
import { FlexMapGrid } from '@/components/booking/FlexMapGrid';
import { ReservationTimer } from '@/components/booking/ReservationTimer';
import { OtpDialog } from '@/components/identity/OtpDialog';
import { PaymentSummary } from '@/components/payment/PaymentSummary';
import { PaymentStatus } from '@/components/payment/PaymentStatus';
import { paymentsApi } from '@/api/payments';
import { useClinicDoctorsQuery, useClinicQuery, useClinicServicesQuery } from '@/hooks/useClinics';
import { useBookingSession } from '@/hooks/useBookingSession';
import { useAvailability } from '@/hooks/useAvailability';
import {
  useCreatePaymentOrderMutation,
  usePaymentStatusQuery,
  useVerifyCheckoutMutation,
} from '@/hooks/usePayments';
import { toLocalDateInputValue } from '@/lib/format';
import type {
  FlexMapAlternative,
  PaymentOrderResponse,
  PaymentStatusResponse,
  SlotItem,
  TimeWindow,
} from '@/types/api';

async function computeHmacSha256Hex(secret: string, message: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await window.crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sig = await window.crypto.subtle.sign('HMAC', key, enc.encode(message));
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function makeTrace(
  toolName: string,
  summary: string,
  status: ToolTraceItem['status'],
  payload?: Record<string, unknown>,
): ToolTraceItem {
  return {
    id: `trace_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    toolName,
    summary,
    status,
    timestamp: new Date().toISOString(),
    payload,
  };
}

export function Book() {
  const { clinicSlug = 'smilecare-dental' } = useParams<{ clinicSlug: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { pushToast } = useToast();

  const clinicQuery = useClinicQuery(clinicSlug);
  const doctorsQuery = useClinicDoctorsQuery(clinicSlug);
  const servicesQuery = useClinicServicesQuery(clinicSlug);

  const clinic = clinicQuery.data || null;
  const doctors = doctorsQuery.data || [];
  const services = servicesQuery.data || [];

  const [selectedServiceId, setSelectedServiceId] = useState<string>('');
  const [selectedDoctorId, setSelectedDoctorId] = useState<string>('');
  const [selectedDate, setSelectedDate] = useState<string>(() => toLocalDateInputValue(1));
  const [preferredWindow, setPreferredWindow] = useState<TimeWindow | null>(null);
  const [maxBudgetMajor, setMaxBudgetMajor] = useState<string>('');
  const [wheelchairOnly, setWheelchairOnly] = useState(false);
  const [editPreferencesOpen, setEditPreferencesOpen] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);

  const [lang, setLang] = useState('en');
  const [sendingMsg, setSendingMsg] = useState(false);
  const [safetyBlockedReply, setSafetyBlockedReply] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessageItem[]>([
    {
      id: 'welcome',
      role: 'assistant',
      content:
        "Hi! Tell me what you need, for example: 'Dental cleaning tomorrow morning under Rs 600'.",
      timestamp: new Date().toISOString(),
    },
  ]);

  const [selectedSlot, setSelectedSlot] = useState<SlotItem | null>(null);
  const [selectedAlt, setSelectedAlt] = useState<FlexMapAlternative | null>(null);
  const [heldSlot, setHeldSlot] = useState<SlotItem | null>(null);
  const [holdingToken, setHoldingToken] = useState<string | null>(null);
  const [otpOpen, setOtpOpen] = useState(false);

  const [paymentOrder, setPaymentOrder] = useState<PaymentOrderResponse | null>(null);
  const [paymentStatus, setPaymentStatus] = useState<PaymentStatusResponse | null>(null);
  const [paymentError, setPaymentError] = useState<string | null>(null);
  const [pactVersion, setPactVersion] = useState(1);
  const [pactSource, setPactSource] = useState('patient_initial');

  const {
    session,
    activeHold,
    loading: sessionLoading,
    error: sessionError,
    initSession,
    refreshSession,
    giveConsent,
    sendMessage,
    acquireHold,
    releaseHold,
  } = useBookingSession(clinicSlug);

  const createOrderMutation = useCreatePaymentOrderMutation(session?.id);
  const verifyCheckoutMutation = useVerifyCheckoutMutation(session?.id);
  const paymentStatusQuery = usePaymentStatusQuery(
    activeHold || paymentOrder ? session?.id : undefined,
  );

  useEffect(() => {
    if (paymentStatusQuery.data) {
      setPaymentStatus(paymentStatusQuery.data);
    }
  }, [paymentStatusQuery.data]);

  const {
    slots,
    alternatives,
    loadingSlots,
    loadingAlternatives,
    error: availabilityError,
    searchSlots,
    searchAlternatives,
    clearAvailabilityCache,
    clearResults,
  } = useAvailability(session?.id);

  const sessionInitSlugRef = useRef<string | null>(null);

  useEffect(() => {
    if (services.length === 0) return;
    const preselectedService = searchParams.get('service');
    if (preselectedService && services.some((item) => item.id === preselectedService)) {
      setSelectedServiceId(preselectedService);
    } else if (!selectedServiceId) {
      setSelectedServiceId(services[0].id);
    }
  }, [services, searchParams, selectedServiceId]);

  useEffect(() => {
    if (sessionInitSlugRef.current === clinicSlug) return;
    sessionInitSlugRef.current = clinicSlug;
    initSession(clinicSlug);
  }, [clinicSlug, initSession]);

  const pactState: BookingPactState = useMemo(() => {
    const activeSlot = heldSlot || selectedSlot;
    const srv = services.find((s) => s.id === (activeSlot?.service_id || selectedServiceId));
    const doc = doctors.find((d) => d.id === (activeSlot?.doctor_id || selectedDoctorId));
    const budgetNum = Number(maxBudgetMajor);

    return {
      version: selectedAlt ? selectedAlt.proposed_version : pactVersion,
      serviceName: activeSlot?.service_name || srv?.name,
      doctorName: activeSlot?.doctor_name || doc?.name,
      slotStartTime: activeSlot?.start_time,
      slotTimezone: activeSlot?.timezone || clinic?.timezone,
      datePreference: selectedDate,
      timeWindow: preferredWindow?.start_local
        ? `${preferredWindow.start_local}–${preferredWindow.end_local}`
        : undefined,
      feeMinor: activeSlot?.fee_minor ?? srv?.price_minor ?? null,
      maxBudgetMinor: budgetNum > 0 ? Math.round(budgetNum * 100) : null,
      currency: activeSlot?.currency || srv?.currency || 'INR',
      accessibilityRequirements: wheelchairOnly ? ['wheelchair_access'] : [],
      allowDoctorChange: !selectedDoctorId,
      approvalSource: selectedAlt ? 'patient_explicit_approval' : pactSource,
    };
  }, [
    heldSlot,
    selectedSlot,
    selectedAlt,
    services,
    doctors,
    selectedServiceId,
    selectedDoctorId,
    selectedDate,
    preferredWindow,
    maxBudgetMajor,
    wheelchairOnly,
    pactVersion,
    pactSource,
    clinic?.timezone,
  ]);

  const runSearchAndFlexMap = useCallback(
    async (
      srvId: string,
      docId: string | null,
      dateVal: string,
      budgetMinor: number | null,
      accessibility: string[] | null,
    ): Promise<ToolTraceItem[]> => {
      const collectedTraces: ToolTraceItem[] = [];
      setHasSearched(true);
      const found = await searchSlots({
        service_id: srvId,
        date: dateVal,
        doctor_id: docId,
      });
      collectedTraces.push(
        makeTrace('tool_search_slots', `${found.length} exact slot(s) on ${dateVal}`, 'ok', {
          service_id: srvId,
          doctor_id: docId,
          date: dateVal,
          slots_count: found.length,
        }),
      );

      if (found.length === 0) {
        const alts = await searchAlternatives({
          service_id: srvId,
          date: dateVal,
          doctor_id: docId,
          preferred_time_window: preferredWindow?.start_local
            ? Number(preferredWindow.start_local.split(':')[0]) < 12
              ? 'morning'
              : 'afternoon'
            : null,
          max_budget_minor: budgetMinor,
          accessibility_requirements: accessibility,
        });
        collectedTraces.push(
          makeTrace(
            'flexmap_explore_alternatives',
            `${alts.length} relaxed alternative(s) found`,
            alts.length > 0 ? 'warning' : 'blocked',
            { alternatives_count: alts.length },
          ),
        );
      }

      return collectedTraces;
    },
    [searchSlots, searchAlternatives, preferredWindow],
  );

  const handleConsent = useCallback(async () => {
    try {
      const updated = await giveConsent();
      if (updated) {
        const consentTraces: ToolTraceItem[] = [
          makeTrace('record_consent', `Session transitioned to ${updated.state}`, 'ok', {
            is_consent_given: updated.is_consent_given,
            state: updated.state,
          }),
        ];

        const targetServiceId = selectedServiceId || services[0]?.id;
        if (targetServiceId) {
          if (!selectedServiceId) {
            setSelectedServiceId(targetServiceId);
          }
          const budgetMinor =
            Number(maxBudgetMajor) > 0 ? Math.round(Number(maxBudgetMajor) * 100) : null;
          const searchTraces = await runSearchAndFlexMap(
            targetServiceId,
            selectedDoctorId || null,
            selectedDate,
            budgetMinor,
            wheelchairOnly ? ['wheelchair_access'] : null,
          );
          consentTraces.push(...searchTraces);
        }

        setMessages((prev) => [
          ...prev,
          {
            id: `consent_${Date.now()}`,
            role: 'assistant',
            content: targetServiceId
              ? 'Thanks! Here are the available times, or tell me what works best for you.'
              : 'Thanks! Ask for an appointment in plain language or open Filters.',
            timestamp: new Date().toISOString(),
            traces: consentTraces,
          },
        ]);
      }
    } catch {
      // handled via apiClient Toast
    }
  }, [
    giveConsent,
    maxBudgetMajor,
    runSearchAndFlexMap,
    selectedDate,
    selectedDoctorId,
    selectedServiceId,
    services,
    wheelchairOnly,
  ]);

  const handleSendMessage = useCallback(
    async (text: string) => {
      if (!session) return;
      setMessages((prev) => [
        ...prev,
        { id: `u_${Date.now()}`, role: 'user', content: text, timestamp: new Date().toISOString() },
      ]);
      setSendingMsg(true);
      setSafetyBlockedReply(null);

      try {
        const res = await sendMessage(text, lang);
        const replyTraces: ToolTraceItem[] = [];

        if (res.safety_interrupted) {
          setSafetyBlockedReply(res.reply);
          replyTraces.push(
            makeTrace(
              'safety_guard_inspect',
              'Emergency or clinical-advice boundary triggered',
              'blocked',
              { session_state: res.session_state, safety_interrupted: true },
            ),
          );
        } else if (res.requires_consent) {
          replyTraces.push(
            makeTrace('consent_gate', 'Patient consent required before slot lookup', 'warning', {
              requires_consent: true,
            }),
          );
        } else if (res.intent) {
          replyTraces.push(
            makeTrace('intent_interpreter', 'Extracted structured booking constraints', 'ok', {
              service_query: res.intent.service_query,
              doctor_query: res.intent.doctor_query,
              date_preference: res.intent.date_preference,
              time_window: res.intent.time_window,
              maximum_fee_minor: res.intent.maximum_fee_minor,
            }),
          );

          let matchedServiceId = selectedServiceId;
          if (res.intent.service_query) {
            const q = res.intent.service_query.toLowerCase();
            const matchSrv = services.find((s) => s.name.toLowerCase().includes(q));
            if (matchSrv) {
              matchedServiceId = matchSrv.id;
              setSelectedServiceId(matchSrv.id);
            }
          }

          let matchedDoctorId: string | null = selectedDoctorId || null;
          if (res.intent.doctor_query) {
            const dq = res.intent.doctor_query.toLowerCase().replace('dr. ', '');
            const matchDoc = doctors.find((d) => d.name.toLowerCase().includes(dq));
            if (matchDoc) {
              matchedDoctorId = matchDoc.id;
              setSelectedDoctorId(matchDoc.id);
            }
          }

          let targetDate = selectedDate;
          if (res.intent.date_preference?.value === 'today') {
            targetDate = toLocalDateInputValue(0);
            setSelectedDate(targetDate);
          } else if (res.intent.date_preference?.value === 'tomorrow') {
            targetDate = toLocalDateInputValue(1);
            setSelectedDate(targetDate);
          }

          if (res.intent.time_window) {
            setPreferredWindow(res.intent.time_window);
          }
          if (res.intent.maximum_fee_minor) {
            setMaxBudgetMajor(String(Math.round(res.intent.maximum_fee_minor / 100)));
          }
          if (res.intent.accessibility_requirements.includes('wheelchair_access')) {
            setWheelchairOnly(true);
          }

          if (session.is_consent_given && matchedServiceId) {
            const searchTraces = await runSearchAndFlexMap(
              matchedServiceId,
              matchedDoctorId,
              targetDate,
              res.intent.maximum_fee_minor ?? null,
              res.intent.accessibility_requirements.length > 0
                ? res.intent.accessibility_requirements
                : null,
            );
            replyTraces.push(...searchTraces);
          }
        }

        setMessages((prev) => [
          ...prev,
          {
            id: `a_${Date.now()}`,
            role: 'assistant',
            content: res.reply,
            timestamp: new Date().toISOString(),
            safetyInterrupted: res.safety_interrupted,
            requiresConsent: res.requires_consent,
            intent: res.intent,
            traces: replyTraces,
          },
        ]);
      } catch {
        // handled via apiClient Toast
      } finally {
        setSendingMsg(false);
      }
    },
    [
      doctors,
      lang,
      runSearchAndFlexMap,
      selectedDate,
      selectedDoctorId,
      selectedServiceId,
      sendMessage,
      services,
      session,
    ],
  );

  const handleHoldSlot = useCallback(
    async (slot: SlotItem, alt?: FlexMapAlternative) => {
      setHoldingToken(slot.slot_token);
      try {
        const hold = await acquireHold(slot.slot_token);
        clearAvailabilityCache();
        setSelectedSlot(slot);
        setSelectedAlt(alt || null);
        if (alt) {
          setPactVersion(alt.proposed_version);
          setPactSource('patient_explicit_approval');
        }
        setHeldSlot(slot);
        setPaymentOrder(null);

        setMessages((prev) => [
          ...prev,
          {
            id: `hold_${Date.now()}`,
            role: 'assistant',
            content: `Placed a 15-minute hold on ${slot.service_name} with ${slot.doctor_name}. Verify your mobile via OTP to continue to payment.`,
            timestamp: new Date().toISOString(),
            traces: [
              makeTrace('tool_create_hold', `Hold ${hold.hold_id} active for 15 min`, 'ok', {
                hold_id: hold.hold_id,
                expires_at: hold.expires_at,
              }),
            ],
          },
        ]);

        pushToast({
          title: 'Slot held for 15 minutes',
          description: 'Verify your mobile via OTP to proceed to payment.',
          tone: 'success',
        });
        if (session && !session.is_identity_verified) {
          setOtpOpen(true);
        }
      } catch {
        // handled via apiClient Toast
      } finally {
        setHoldingToken(null);
      }
    },
    [acquireHold, clearAvailabilityCache, pushToast, session],
  );

  const handleCreateOrder = async () => {
    if (!session) return;
    setPaymentError(null);
    try {
      const order = await createOrderMutation.mutateAsync();
      setPaymentOrder(order);
      await refreshSession(session.id);
      const st = await paymentsApi.getStatus(session.id);
      setPaymentStatus(st);
      setMessages((prev) => [
        ...prev,
        {
          id: `order_${Date.now()}`,
          role: 'assistant',
          content: `Payment order ${order.order_id} created. Complete verification to finalize your appointment.`,
          timestamp: new Date().toISOString(),
          traces: [
            makeTrace('tool_create_payment_order', `Order ${order.order_id}`, 'ok', {
              order_id: order.order_id,
              amount_minor: order.amount_minor,
              currency: order.currency,
            }),
          ],
        },
      ]);
    } catch (err) {
      setPaymentError(err instanceof Error ? err.message : 'Unable to create payment order.');
    }
  };

  const handleVerifySandboxPayment = async () => {
    if (!session || !paymentOrder) return;
    setPaymentError(null);
    try {
      const fakePaymentId = `pay_demo_${Date.now().toString(36)}`;
      const secret = import.meta.env.VITE_RAZORPAY_DEMO_SECRET || 'astrix_test_secret_123456789';
      const signature = await computeHmacSha256Hex(
        secret,
        `${paymentOrder.order_id}|${fakePaymentId}`,
      );

      const confirmation = await verifyCheckoutMutation.mutateAsync({
        session_id: session.id,
        razorpay_order_id: paymentOrder.order_id,
        razorpay_payment_id: fakePaymentId,
        razorpay_signature: signature,
      });

      const storedRaw = localStorage.getItem('astrix_recent_appointments');
      const prevIds: string[] = storedRaw ? JSON.parse(storedRaw) : [];
      const nextIds = Array.from(new Set([confirmation.appointment_public_id, ...prevIds])).slice(
        0,
        10,
      );
      localStorage.setItem('astrix_recent_appointments', JSON.stringify(nextIds));

      pushToast({
        title: 'Appointment confirmed',
        description: `Reference: ${confirmation.appointment_public_id}`,
        tone: 'success',
      });
      navigate(`/confirmation/${confirmation.appointment_public_id}`);
    } catch (err) {
      setPaymentError(err instanceof Error ? err.message : 'Checkout verification failed.');
      if (session) {
        const st = await paymentsApi.getStatus(session.id).catch(() => null);
        if (st) setPaymentStatus(st);
      }
    }
  };

  const handleResetSession = async () => {
    clearResults();
    setHasSearched(false);
    setSelectedSlot(null);
    setSelectedAlt(null);
    setHeldSlot(null);
    setPaymentOrder(null);
    setPaymentStatus(null);
    setSafetyBlockedReply(null);
    await initSession(clinicSlug, true);
    setMessages([
      {
        id: 'welcome',
        role: 'assistant',
        content:
          "Hi! Tell me what you need, for example: 'Dental cleaning tomorrow morning under Rs 600'.",
        timestamp: new Date().toISOString(),
      },
    ]);
    pushToast({ title: 'Started fresh booking session', tone: 'info' });
  };

  const handleManualSearch = async () => {
    if (!selectedServiceId) return;
    const budgetMinor = Number(maxBudgetMajor) > 0 ? Math.round(Number(maxBudgetMajor) * 100) : null;
    const searchTraces = await runSearchAndFlexMap(
      selectedServiceId,
      selectedDoctorId || null,
      selectedDate,
      budgetMinor,
      wheelchairOnly ? ['wheelchair_access'] : null,
    );
    setMessages((prev) => [
      ...prev,
      {
        id: `search_${Date.now()}`,
        role: 'assistant',
        content: `Checked clinic availability for ${selectedDate}.`,
        timestamp: new Date().toISOString(),
        traces: searchTraces,
      },
    ]);
  };

  const filtersForm = (
    <div className="space-y-3">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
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

        <div className="space-y-1">
          <label className="block text-xs font-medium text-ink">Doctor (Optional)</label>
          <select
            value={selectedDoctorId}
            onChange={(e) => setSelectedDoctorId(e.target.value)}
            className="w-full h-9 rounded-[6px] border border-border-strong bg-surface px-2.5 text-sm text-ink focus:outline-none focus:border-accent"
          >
            <option value="">Any eligible doctor</option>
            {doctors.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
        </div>

        <Input
          type="date"
          label="Preferred Date"
          value={selectedDate}
          onChange={(e) => setSelectedDate(e.target.value)}
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
        <Input
          type="number"
          label="Max Budget (INR)"
          placeholder="e.g. 600"
          value={maxBudgetMajor}
          onChange={(e) => setMaxBudgetMajor(e.target.value)}
        />

        <label className="flex items-center gap-2 h-9 px-3 rounded-[6px] border border-border bg-surface text-xs font-medium text-ink cursor-pointer">
          <input
            type="checkbox"
            checked={wheelchairOnly}
            onChange={(e) => setWheelchairOnly(e.target.checked)}
            className="rounded border-border-strong text-accent focus:ring-accent"
          />
          <span>Wheelchair-accessible operatory</span>
        </label>
      </div>

      <div className="flex flex-wrap gap-2">
        <Button
          size="sm"
          disabled={!session?.is_consent_given || !selectedServiceId}
          loading={loadingSlots}
          onClick={handleManualSearch}
          iconLeft={<CalendarSearch className="w-3.5 h-3.5" />}
        >
          Search Slots
        </Button>
      </div>
    </div>
  );

  const handleToggleFilters = useCallback(() => {
    setEditPreferencesOpen((prev) => !prev);
  }, []);

  const handleSelectSlot = useCallback((slot: SlotItem, alt?: FlexMapAlternative) => {
    setSelectedSlot(slot);
    setSelectedAlt(alt || null);
    if (alt) {
      setPactVersion(alt.proposed_version);
      setPactSource('patient_explicit_approval');
    }
  }, []);

  const handleReleaseActiveHold = useCallback(async () => {
    if (!activeHold) return;
    await releaseHold();
    clearAvailabilityCache();
    setHeldSlot(null);
    setPaymentOrder(null);
    setMessages((prev) => [
      ...prev,
      {
        id: `rel_${Date.now()}`,
        role: 'assistant',
        content: 'Temporary slot hold released. You can pick another slot.',
        timestamp: new Date().toISOString(),
        traces: [makeTrace('release_hold', `Released hold ${activeHold.hold_id}`, 'warning')],
      },
    ]);
  }, [activeHold, clearAvailabilityCache, releaseHold]);

  const handleExploreAlternatives = useCallback(() => {
    if (!session?.is_consent_given || !selectedServiceId) return;
    setHasSearched(true);
    searchAlternatives({
      service_id: selectedServiceId,
      date: selectedDate,
      doctor_id: selectedDoctorId || null,
    });
  }, [
    searchAlternatives,
    selectedDate,
    selectedDoctorId,
    selectedServiceId,
    session?.is_consent_given,
  ]);

  const handleQuickDateSelect = useCallback(
    async (nextDate: string) => {
      setSelectedDate(nextDate);
      if (!session?.is_consent_given) return;
      const targetServiceId = selectedServiceId || services[0]?.id;
      if (!targetServiceId) return;
      const budgetMinor =
        Number(maxBudgetMajor) > 0 ? Math.round(Number(maxBudgetMajor) * 100) : null;
      await runSearchAndFlexMap(
        targetServiceId,
        selectedDoctorId || null,
        nextDate,
        budgetMinor,
        wheelchairOnly ? ['wheelchair_access'] : null,
      );
    },
    [
      maxBudgetMajor,
      runSearchAndFlexMap,
      selectedDoctorId,
      selectedServiceId,
      services,
      session?.is_consent_given,
      wheelchairOnly,
    ],
  );

  const isConsented = Boolean(session?.is_consent_given);
  const hasTimesAvailable = slots.length > 0 || alternatives.length > 0;
  const hasStickyMobileConfirm = Boolean((selectedSlot || heldSlot) && !activeHold);

  return (
    <PublicLayout pageTitle={clinic ? `Book — ${clinic.name}` : 'Book Appointment'}>
      <div
        className={`mx-auto max-w-6xl min-h-[calc(100vh-11rem)] flex flex-col px-4 sm:px-6 py-6 sm:py-8 space-y-5 ${
          hasStickyMobileConfirm ? 'pb-24 sm:pb-8' : ''
        }`}
      >
        {/* StepRail: Request > Slot > Verify > Pay > Confirmed */}
        <StepRail
          state={session?.state}
          isConsentGiven={session?.is_consent_given}
          isIdentityVerified={session?.is_identity_verified}
          hasHold={Boolean(activeHold)}
        />

        {sessionError && (
          <div
            role="alert"
            className="rounded-[12px] border border-danger-border bg-danger-soft px-4 py-3 text-xs text-danger"
          >
            {sessionError}
          </div>
        )}

        {!isConsented ? (
          <div className="flex-1 flex items-center justify-center py-6">
            <div className="w-full max-w-[560px] rounded-[12px] border border-border bg-surface p-6 sm:p-8 text-center space-y-5 shadow-card">
              <div className="mx-auto h-10 w-10 rounded-[10px] border border-accent-border bg-accent-soft text-accent flex items-center justify-center">
                <ShieldCheck className="w-5 h-5" />
              </div>

              <img
                src={
                  clinicSlug.toLowerCase().includes('dental')
                    ? '/images/dentist-patient.jpg'
                    : '/images/general-clinic.jpg'
                }
                alt={
                  clinicSlug.toLowerCase().includes('dental')
                    ? 'Dentist consulting with patient'
                    : 'Doctor consulting in general clinic'
                }
                className="w-full h-28 object-cover object-top rounded-[10px] border border-border"
              />

              <div className="space-y-2">
                <h1 className="font-serif text-2xl sm:text-3xl font-semibold text-ink">
                  {clinic?.name || clinicSlug}
                </h1>
                <p className="text-sm text-ink-muted">
                  Accept our scheduling and privacy terms to see available times.
                </p>
              </div>

              {!session && (
                <p className="inline-flex items-center justify-center gap-1.5 text-xs text-ink-subtle">
                  <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                  <span>Getting things ready...</span>
                </p>
              )}

              <div>
                <Button
                  size="lg"
                  onClick={handleConsent}
                  disabled={!session}
                  loading={sessionLoading || sendingMsg}
                  className="w-full sm:w-auto min-w-[220px]"
                >
                  Accept &amp; Continue
                </Button>
              </div>

              <p className="text-xs text-ink-subtle">
                Your details are verified by SMS before payment
              </p>
            </div>
          </div>
        ) : (
          <>
            {/* Session Header */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h1 className="font-serif text-2xl sm:text-3xl font-semibold text-ink">
                {clinic?.name || clinicSlug}
              </h1>

              <Button
                size="sm"
                variant="outline"
                title={session?.public_id ? `Session: ${session.public_id}` : undefined}
                onClick={handleResetSession}
                loading={sessionLoading}
                iconLeft={<RefreshCw className="w-3.5 h-3.5" />}
              >
                Start over
              </Button>
            </div>

            {safetyBlockedReply && (
              <div
                role="alert"
                className="rounded-[12px] border border-danger-border bg-danger-soft px-4 py-3 flex items-start gap-2.5 text-xs text-ink"
              >
                <AlertOctagon className="w-4 h-4 text-danger shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold text-danger">
                    Safety boundary triggered — booking paused
                  </p>
                  <p className="mt-0.5 text-ink-muted leading-relaxed">{safetyBlockedReply}</p>
                </div>
              </div>
            )}

            {/* Two-column workspace: Left ChatPanel (~45%), Right Sticky Available times & Summary (~55%) */}
            <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,45fr)_minmax(0,55fr)] gap-5 items-start">
              {/* Left: ChatPanel (stacks second on phones once times are available) */}
              <div className={hasTimesAvailable ? 'order-2 lg:order-1' : 'order-1'}>
                <ChatPanel
                  messages={messages}
                  isConsentGiven={isConsented}
                  sending={sendingMsg || sessionLoading}
                  lang={lang}
                  onChangeLang={setLang}
                  onConsent={handleConsent}
                  onSendMessage={handleSendMessage}
                />
              </div>

              {/* Right: Sticky column with Hold Timer, Available times, Booking summary, Verify & Pay */}
              <div
                className={`space-y-4 lg:sticky lg:top-20 ${
                  hasTimesAvailable ? 'order-1 lg:order-2' : 'order-2'
                }`}
              >
                {activeHold && (
                  <ReservationTimer
                    hold={activeHold}
                    releasing={sessionLoading}
                    onRelease={handleReleaseActiveHold}
                  />
                )}

                {clinicQuery.isLoading || servicesQuery.isLoading ? (
                  <Skeleton className="h-52 w-full" />
                ) : (
                  <FlexMapGrid
                    targetDate={selectedDate}
                    preferredWindow={preferredWindow}
                    slots={slots}
                    alternatives={alternatives}
                    hasSearched={hasSearched}
                    loading={loadingSlots || loadingAlternatives}
                    holdingToken={holdingToken}
                    selectedSlotToken={heldSlot?.slot_token || selectedSlot?.slot_token}
                    error={availabilityError}
                    filtersOpen={editPreferencesOpen}
                    onToggleFilters={handleToggleFilters}
                    filtersContent={filtersForm}
                    onSelectDate={handleQuickDateSelect}
                    onSelectSlot={handleSelectSlot}
                    onExploreAlternatives={
                      session?.is_consent_given && selectedServiceId
                        ? handleExploreAlternatives
                        : undefined
                    }
                  />
                )}

                {/* Booking Summary — shown directly under Available times once a time is selected */}
                {(selectedSlot || heldSlot) && (
                  <PactCard
                    pact={pactState}
                    canConfirm={Boolean((selectedSlot || heldSlot) && !activeHold)}
                    isConfirmedHold={Boolean(activeHold)}
                    confirming={Boolean(holdingToken)}
                    onConfirm={
                      selectedSlot && !activeHold
                        ? () => handleHoldSlot(selectedSlot, selectedAlt || undefined)
                        : undefined
                    }
                  />
                )}

                {/* Verify & Pay */}
                {activeHold && session && (
                  <PaymentSummary
                    slot={heldSlot}
                    hold={activeHold}
                    order={paymentOrder}
                    isIdentityVerified={session.is_identity_verified}
                    creatingOrder={createOrderMutation.isPending}
                    verifyingPayment={verifyCheckoutMutation.isPending}
                    onOpenOtp={() => setOtpOpen(true)}
                    onCreateOrder={handleCreateOrder}
                    onVerifySandboxPayment={handleVerifySandboxPayment}
                  />
                )}

                <PaymentStatus
                  paymentStatus={paymentStatus}
                  errorMessage={paymentError}
                  loading={paymentStatusQuery.isFetching}
                  onRefresh={async () => {
                    if (!session) return;
                    const st = await paymentsApi.getStatus(session.id);
                    setPaymentStatus(st);
                  }}
                />
              </div>
            </div>
          </>
        )}
      </div>

      {session && (
        <OtpDialog
          open={otpOpen}
          onClose={() => setOtpOpen(false)}
          sessionId={session.id}
          initialMobile={session.patient_mobile}
          initialName={session.patient_name}
          onVerified={async () => {
            await refreshSession(session.id);
            setMessages((prev) => [
              ...prev,
              {
                id: `otp_${Date.now()}`,
                role: 'assistant',
                content: 'Mobile number verified. You can now create your payment order.',
                timestamp: new Date().toISOString(),
                traces: [makeTrace('tool_verify_otp', 'Patient mobile verified', 'ok')],
              },
            ]);
            pushToast({
              title: 'Identity verified',
              description: 'You can now create the Razorpay payment order.',
              tone: 'success',
            });
          }}
        />
      )}
    </PublicLayout>
  );
}
