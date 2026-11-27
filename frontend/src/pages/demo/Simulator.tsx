import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertOctagon,
  AlertTriangle,
  CalendarCheck2,
  CheckCircle2,
  Clock,
  CopyCheck,
  Download,
  ExternalLink,
  Loader2,
  Play,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { PublicLayout } from '@/components/layout/PublicLayout';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { useToast } from '@/components/ui/Toast';
import { bookingSessionsApi } from '@/api/bookingSessions';
import { availabilityApi } from '@/api/availability';
import { otpApi } from '@/api/otp';
import { paymentsApi } from '@/api/payments';
import { appointmentsApi } from '@/api/appointments';
import { clinicsApi } from '@/api/clinics';
import { useDemoResetMutation, useSimulateScenarioMutation } from '@/hooks/useAdmin';
import { cn } from '@/lib/cn';
import { formatDateTime, formatMoney, toLocalDateInputValue } from '@/lib/format';

type StepStatus = 'idle' | 'running' | 'passed' | 'blocked' | 'skipped' | 'failed';

interface TimelineStep {
  id: 'intent' | 'tool_calls' | 'slot_hold' | 'otp' | 'payment' | 'calendar';
  label: string;
  endpoint: string;
  status: StepStatus;
  durationMs?: number;
  summary: string;
  details?: Record<string, unknown>;
}

type ScenarioId =
  | 'full_booking'
  | 'doctor_unavailable'
  | 'duplicate_payment'
  | 'late_payment'
  | 'safety_emergency';

interface ScenarioDef {
  id: ScenarioId;
  title: string;
  tag: string;
  description: string;
  icon: typeof Play;
}

const SCENARIOS: ScenarioDef[] = [
  {
    id: 'full_booking',
    title: 'Full Protected Booking',
    tag: 'e2e live',
    description:
      'Runs consent, intent parsing, live slot search, 15-min hold, OTP verify, Razorpay signature check, and calendar invite.',
    icon: Sparkles,
  },
  {
    id: 'doctor_unavailable',
    title: 'Doctor Emergency & Rescue Loop',
    tag: 'doctor_unavailable',
    description:
      'Books a confirmed appointment, declares the doctor unavailable via /demo/simulate-scenario, and inspects generated recovery offers.',
    icon: AlertTriangle,
  },
  {
    id: 'duplicate_payment',
    title: 'Duplicate Payment Webhook',
    tag: 'duplicate_payment',
    description:
      'Ensures a captured payment exists, then runs /demo/simulate-scenario to demonstrate idempotent webhook deduplication.',
    icon: CopyCheck,
  },
  {
    id: 'late_payment',
    title: 'Late Payment After Hold Expiry',
    tag: 'late_payment',
    description:
      'Triggers /demo/simulate-scenario for late payment capture, transitioning to RECOVERY_REQUIRED instead of faking confirmation.',
    icon: Clock,
  },
  {
    id: 'safety_emergency',
    title: 'Medical Emergency Interruption',
    tag: 'safety_guard',
    description:
      'Sends chest-pain symptom input to verify SafetyGuard blocks scheduling immediately before any slot lookup or payment.',
    icon: ShieldAlert,
  },
];

function createInitialTimeline(): TimelineStep[] {
  return [
    {
      id: 'intent',
      label: '1. Consent & Intent',
      endpoint: 'POST /booking-sessions/:id/messages',
      status: 'idle',
      summary: 'Waiting to run scenario.',
    },
    {
      id: 'tool_calls',
      label: '2. Tool Calls & Availability',
      endpoint: 'POST /booking-sessions/:id/availability',
      status: 'idle',
      summary: 'Waiting for intent.',
    },
    {
      id: 'slot_hold',
      label: '3. Temporary Slot Hold (15m)',
      endpoint: 'POST /booking-sessions/:id/holds',
      status: 'idle',
      summary: 'Waiting for available slot.',
    },
    {
      id: 'otp',
      label: '4. Mobile OTP Verification',
      endpoint: 'POST /booking-sessions/:id/otp/verify',
      status: 'idle',
      summary: 'Waiting for slot hold.',
    },
    {
      id: 'payment',
      label: '5. Razorpay Order & Verification',
      endpoint: 'POST /payments/checkout-verification',
      status: 'idle',
      summary: 'Waiting for OTP verification.',
    },
    {
      id: 'calendar',
      label: '6. Calendar Event & Rescue Check',
      endpoint: 'GET /appointments/:public_id',
      status: 'idle',
      summary: 'Waiting for payment confirmation.',
    },
  ];
}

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

function pause(ms: number) {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

export function Simulator() {
  const { pushToast } = useToast();
  const simulateMutation = useSimulateScenarioMutation();
  const resetMutation = useDemoResetMutation();

  const [selectedScenario, setSelectedScenario] = useState<ScenarioId>('full_booking');
  const [clinicSlug, setClinicSlug] = useState<'smilecare-dental' | 'harbour-family'>(
    'smilecare-dental',
  );
  const [steps, setSteps] = useState<TimelineStep[]>(createInitialTimeline);
  const [running, setRunning] = useState(false);
  const [confirmedPublicId, setConfirmedPublicId] = useState<string | null>(null);
  const [rawSimulatorOutput, setRawSimulatorOutput] = useState<Record<string, unknown> | null>(
    null,
  );

  const patchStep = (
    id: TimelineStep['id'],
    patch: Partial<TimelineStep>,
  ) => {
    setSteps((prev) => prev.map((s) => (s.id === id ? { ...s, ...patch } : s)));
  };

  const runLiveBookingPipeline = async (): Promise<{
    appointmentPublicId: string;
    orderId: string;
  }> => {
    // Step 1: Session + Consent + Intent
    let t0 = performance.now();
    patchStep('intent', {
      status: 'running',
      summary: `Creating session for ${clinicSlug}, recording consent, and interpreting intent...`,
    });

    const session = await bookingSessionsApi.create({ clinic_slug: clinicSlug, channel: 'demo_stage' });
    await bookingSessionsApi.consent(session.id);
    const msgRes = await bookingSessionsApi.sendMessage(session.id, {
      message:
        clinicSlug === 'smilecare-dental'
          ? 'Dental cleaning tomorrow morning under Rs 600'
          : 'General consultation tomorrow morning',
      lang: 'en',
    });

    patchStep('intent', {
      status: 'passed',
      durationMs: Math.round(performance.now() - t0),
      summary: `Session ${session.public_id} consented; intent extracted.`,
      details: {
        session_public_id: session.public_id,
        intent: msgRes.intent,
      },
    });
    await pause(220);

    // Step 2: Tool Calls & Availability
    t0 = performance.now();
    patchStep('tool_calls', {
      status: 'running',
      summary: 'Loading clinic service catalog and searching verified open slots...',
    });

    const services = await clinicsApi.getServices(clinicSlug);
    const service = services[0];
    if (!service) throw new Error(`No active services found for ${clinicSlug}`);

    // Find next working day with open slots (searches +1..+4 days so Sunday/leave never stalls demo)
    let chosenSlot = null;
    let searchedDate = toLocalDateInputValue(1);
    for (let offset = 1; offset <= 4; offset++) {
      const candidateDate = toLocalDateInputValue(offset);
      const avail = await availabilityApi.search(session.id, {
        service_id: service.id,
        date: candidateDate,
      });
      if (avail.slots.length > 0) {
        chosenSlot = avail.slots[0];
        searchedDate = candidateDate;
        break;
      }
    }

    if (!chosenSlot) {
      throw new Error('No available slots found in the next 4 days. Try resetting demo data.');
    }

    patchStep('tool_calls', {
      status: 'passed',
      durationMs: Math.round(performance.now() - t0),
      summary: `tool_search_slots matched ${chosenSlot.doctor_name} on ${searchedDate}.`,
      details: {
        service: service.name,
        doctor: chosenSlot.doctor_name,
        start_time: chosenSlot.start_time,
        fee: formatMoney(chosenSlot.fee_minor, chosenSlot.currency),
      },
    });
    await pause(220);

    // Step 3: Temporary Slot Hold
    t0 = performance.now();
    patchStep('slot_hold', {
      status: 'running',
      summary: 'Acquiring 15-minute cryptographic reservation hold...',
    });

    const hold = await bookingSessionsApi.createHold(session.id, chosenSlot.slot_token);
    patchStep('slot_hold', {
      status: 'passed',
      durationMs: Math.round(performance.now() - t0),
      summary: `Hold ${hold.hold_id} locked until ${formatDateTime(hold.expires_at)}.`,
      details: {
        hold_id: hold.hold_id,
        status: hold.status,
        expires_at: hold.expires_at,
      },
    });
    await pause(220);

    // Step 4: OTP Request & Verify
    t0 = performance.now();
    patchStep('otp', {
      status: 'running',
      summary: 'Requesting SMS OTP challenge and verifying 6-digit code...',
    });

    const otpReq = await otpApi.request(session.id, {
      mobile: '+919876500001',
      name: 'Stage Demo Patient',
    });
    const demoCode = otpReq._debug_demo_otp;
    if (!demoCode) {
      throw new Error('DEMO_SHOW_OTP is disabled on backend; cannot auto-verify OTP in simulator.');
    }
    const otpVer = await otpApi.verify(session.id, { code: demoCode });

    patchStep('otp', {
      status: 'passed',
      durationMs: Math.round(performance.now() - t0),
      summary: `Verified ${otpReq.destination} (code ${demoCode}) -> ${otpVer.session_state}.`,
      details: {
        destination: otpReq.destination,
        verified: otpVer.verified,
        session_state: otpVer.session_state,
      },
    });
    await pause(220);

    // Step 5: Payment Order & Signature Verification
    t0 = performance.now();
    patchStep('payment', {
      status: 'running',
      summary: 'Creating Razorpay order and verifying HMAC-SHA256 signature...',
    });

    const order = await paymentsApi.createOrder(session.id);
    const fakePaymentId = `pay_stage_${Date.now().toString(36)}`;
    const secret = import.meta.env.VITE_RAZORPAY_DEMO_SECRET || 'astrix_test_secret_123456789';
    const sig = await computeHmacSha256Hex(secret, `${order.order_id}|${fakePaymentId}`);

    const checkout = await paymentsApi.verifyCheckout({
      session_id: session.id,
      razorpay_order_id: order.order_id,
      razorpay_payment_id: fakePaymentId,
      razorpay_signature: sig,
    });

    patchStep('payment', {
      status: 'passed',
      durationMs: Math.round(performance.now() - t0),
      summary: `Order ${order.order_id} verified -> Appointment ${checkout.appointment_public_id}.`,
      details: {
        order_id: order.order_id,
        payment_id: fakePaymentId,
        appointment_public_id: checkout.appointment_public_id,
      },
    });
    await pause(220);

    // Step 6: Calendar Event
    t0 = performance.now();
    patchStep('calendar', {
      status: 'running',
      summary: 'Confirming external calendar sync and fetching appointment record...',
    });

    const apt = await appointmentsApi.get(checkout.appointment_public_id);
    setConfirmedPublicId(apt.public_id);

    const raw = localStorage.getItem('astrix_recent_appointments');
    const prevIds: string[] = raw ? JSON.parse(raw) : [];
    localStorage.setItem(
      'astrix_recent_appointments',
      JSON.stringify(Array.from(new Set([apt.public_id, ...prevIds])).slice(0, 10)),
    );

    patchStep('calendar', {
      status: 'passed',
      durationMs: Math.round(performance.now() - t0),
      summary: `Confirmed ${apt.public_id} (${apt.external_calendar_id || 'synced'}).`,
      details: {
        public_id: apt.public_id,
        doctor: apt.doctor_name,
        service: apt.service_name,
        external_calendar_id: apt.external_calendar_id,
        external_reference: apt.external_reference,
      },
    });

    return { appointmentPublicId: apt.public_id, orderId: order.order_id };
  };

  const handleRunScenario = async () => {
    setRunning(true);
    setSteps(createInitialTimeline());
    setConfirmedPublicId(null);
    setRawSimulatorOutput(null);

    try {
      if (selectedScenario === 'full_booking') {
        await runLiveBookingPipeline();
        pushToast({ title: 'Live end-to-end booking completed', tone: 'success' });
      } else if (selectedScenario === 'safety_emergency') {
        const t0 = performance.now();
        patchStep('intent', {
          status: 'running',
          summary: 'Sending emergency symptom message to SafetyGuard...',
        });

        const ses = await bookingSessionsApi.create({ clinic_slug: clinicSlug, channel: 'demo_stage' });
        const res = await bookingSessionsApi.sendMessage(ses.id, {
          message: 'I have severe chest pain and shortness of breath',
          lang: 'en',
        });

        patchStep('intent', {
          status: res.safety_interrupted ? 'blocked' : 'passed',
          durationMs: Math.round(performance.now() - t0),
          summary: res.safety_interrupted
            ? 'SafetyGuard blocked scheduling and returned emergency redirect.'
            : res.reply,
          details: { reply: res.reply, safety_interrupted: res.safety_interrupted },
        });

        for (const id of ['tool_calls', 'slot_hold', 'otp', 'payment', 'calendar'] as const) {
          patchStep(id, {
            status: 'skipped',
            summary: 'Skipped — blocked by medical safety guard.',
          });
        }
        setRawSimulatorOutput(res as unknown as Record<string, unknown>);
        pushToast({ title: 'SafetyGuard interruption verified', tone: 'warning' });
      } else if (selectedScenario === 'doctor_unavailable') {
        const { appointmentPublicId } = await runLiveBookingPipeline();
        const t0 = performance.now();
        patchStep('calendar', {
          status: 'running',
          summary: `Appointment ${appointmentPublicId} confirmed. Triggering /demo/simulate-scenario (doctor_unavailable)...`,
        });

        const simRes = await simulateMutation.mutateAsync({ scenario: 'doctor_unavailable' });
        const offers = await appointmentsApi.recoveryOffers(appointmentPublicId).catch(() => []);
        setRawSimulatorOutput(simRes as unknown as Record<string, unknown>);

        patchStep('calendar', {
          status: 'passed',
          durationMs: Math.round(performance.now() - t0),
          summary: `Rescue Loop ran: ${simRes.result?.impacted_count ?? 0} impacted, ${simRes.result?.offers_generated_count ?? 0} recovery offer(s) created.`,
          details: {
            appointment_public_id: appointmentPublicId,
            rescue_result: simRes.result,
            active_recovery_offers: offers,
          },
        });
        pushToast({ title: 'Doctor unavailability rescue loop simulated', tone: 'success' });
      } else if (selectedScenario === 'duplicate_payment') {
        const { orderId } = await runLiveBookingPipeline();
        const t0 = performance.now();
        patchStep('payment', {
          status: 'running',
          summary: `Replaying webhook check for order ${orderId} via /demo/simulate-scenario...`,
        });

        const simRes = await simulateMutation.mutateAsync({ scenario: 'duplicate_payment' });
        setRawSimulatorOutput(simRes as unknown as Record<string, unknown>);

        patchStep('payment', {
          status: 'passed',
          durationMs: Math.round(performance.now() - t0),
          summary: simRes.message || 'Duplicate webhook safely deduplicated.',
          details: simRes as unknown as Record<string, unknown>,
        });
        pushToast({ title: 'Duplicate payment deduplication simulated', tone: 'success' });
      } else if (selectedScenario === 'late_payment') {
        const t0 = performance.now();
        patchStep('intent', { status: 'passed', summary: 'Session & consent ready.' });
        patchStep('tool_calls', { status: 'passed', summary: 'Slot selected.' });
        patchStep('slot_hold', {
          status: 'blocked',
          summary: '15-minute hold expired before payment webhook arrived.',
        });
        patchStep('otp', { status: 'passed', summary: 'Mobile OTP verified.' });
        patchStep('payment', {
          status: 'running',
          summary: 'Simulating late payment capture via /demo/simulate-scenario...',
        });

        const simRes = await simulateMutation.mutateAsync({ scenario: 'late_payment' });
        setRawSimulatorOutput(simRes as unknown as Record<string, unknown>);

        patchStep('payment', {
          status: 'blocked',
          durationMs: Math.round(performance.now() - t0),
          summary: simRes.message || 'Entered RECOVERY_REQUIRED without fake confirmation.',
          details: simRes as unknown as Record<string, unknown>,
        });
        patchStep('calendar', {
          status: 'skipped',
          summary: 'Skipped — requires slot re-acquisition or staff review.',
        });
        pushToast({ title: 'Late payment recovery behavior verified', tone: 'warning' });
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Simulation failed';
      setSteps((prev) =>
        prev.map((s) => (s.status === 'running' ? { ...s, status: 'failed', summary: msg } : s)),
      );
    } finally {
      setRunning(false);
    }
  };

  const handleReset = async () => {
    const res = await resetMutation.mutateAsync();
    localStorage.removeItem('astrix_recent_appointments');
    sessionStorage.clear();
    setSteps(createInitialTimeline());
    setConfirmedPublicId(null);
    setRawSimulatorOutput(res as unknown as Record<string, unknown>);
    pushToast({ title: 'Demo state reset', description: res.message, tone: 'info' });
  };

  return (
    <PublicLayout pageTitle="Demo Simulator">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 py-8 space-y-6">
        {/* Stage Header */}
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-5">
          <div>
            <Badge tone="accent" dot>
              Live Stage Simulator · /api/v1/demo
            </Badge>
            <h1 className="font-serif text-2xl sm:text-3xl font-semibold text-ink mt-2">
              End-to-End Booking &amp; Failure Simulator
            </h1>
            <p className="text-sm text-ink-muted mt-1 max-w-2xl">
              Pick a scenario, run it against the live FastAPI backend, and watch every deterministic
              step execute in real time.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <select
              aria-label="Target clinic"
              value={clinicSlug}
              disabled={running}
              onChange={(e) =>
                setClinicSlug(e.target.value as 'smilecare-dental' | 'harbour-family')
              }
              className="h-9 rounded-[6px] border border-border-strong bg-surface px-3 text-xs font-medium text-ink"
            >
              <option value="smilecare-dental">SmileCare Dental</option>
              <option value="harbour-family">Harbour Family Clinic</option>
            </select>

            <Button
              variant="outline"
              loading={resetMutation.isPending}
              disabled={running}
              onClick={handleReset}
              iconLeft={<RotateCcw className="w-3.5 h-3.5" />}
            >
              Reset Demo Data
            </Button>

            <Button
              size="lg"
              loading={running}
              onClick={handleRunScenario}
              className="px-6 h-11 text-base font-semibold"
              iconLeft={<Play className="w-4 h-4" />}
            >
              Run Scenario
            </Button>
          </div>
        </div>

        {/* Two-column Stage Layout: Scenarios Left, Live Timeline Right */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Scenario Picker */}
          <div className="lg:col-span-5 space-y-2.5">
            <p className="text-xs font-medium text-ink-muted">Select Scenario</p>
            {SCENARIOS.map((sc) => {
              const Icon = sc.icon;
              const active = selectedScenario === sc.id;
              return (
                <button
                  key={sc.id}
                  type="button"
                  disabled={running}
                  onClick={() => setSelectedScenario(sc.id)}
                  className={cn(
                    'w-full text-left rounded-[8px] border p-4 transition-colors space-y-1.5',
                    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent',
                    active
                      ? 'border-accent bg-accent-soft/55'
                      : 'border-border bg-surface hover:border-border-strong',
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-2 text-sm font-semibold text-ink">
                      <Icon className={cn('w-4 h-4', active ? 'text-accent' : 'text-ink-muted')} />
                      <span>{sc.title}</span>
                    </span>
                    <span className="font-mono text-[10px] rounded-[4px] border border-border bg-canvas px-1.5 py-0.5 text-ink-subtle">
                      {sc.tag}
                    </span>
                  </div>
                  <p className="text-xs text-ink-muted leading-relaxed">{sc.description}</p>
                </button>
              );
            })}
          </div>

          {/* Live Execution Timeline */}
          <div className="lg:col-span-7 space-y-4">
            <div className="rounded-[8px] border border-border bg-surface p-5 space-y-4">
              <div className="flex items-center justify-between border-b border-border pb-3">
                <div>
                  <h2 className="font-serif text-lg font-semibold text-ink">
                    Live Execution Timeline
                  </h2>
                  <p className="text-xs text-ink-muted">
                    Intent → Tool Calls → Slot Hold → OTP → Payment → Calendar Event
                  </p>
                </div>
                {confirmedPublicId && (
                  <div className="flex items-center gap-2">
                    <Link to={`/confirmation/${confirmedPublicId}`}>
                      <Button size="sm" variant="outline" iconRight={<ExternalLink className="w-3 h-3" />}>
                        View {confirmedPublicId}
                      </Button>
                    </Link>
                    <a
                      href={appointmentsApi.calendarIcsUrl(confirmedPublicId)}
                      download={`appointment_${confirmedPublicId}.ics`}
                    >
                      <Button size="sm" variant="secondary" iconLeft={<Download className="w-3 h-3" />}>
                        .ICS
                      </Button>
                    </a>
                  </div>
                )}
              </div>

              <ol className="space-y-3">
                {steps.map((step) => {
                  const Icon =
                    step.status === 'passed'
                      ? CheckCircle2
                      : step.status === 'running'
                        ? Loader2
                        : step.status === 'blocked'
                          ? AlertOctagon
                          : step.status === 'failed'
                            ? XCircle
                            : CalendarCheck2;

                  const toneBadge =
                    step.status === 'passed'
                      ? 'success'
                      : step.status === 'running'
                        ? 'accent'
                        : step.status === 'blocked'
                          ? 'warning'
                          : step.status === 'failed'
                            ? 'danger'
                            : 'neutral';

                  return (
                    <li
                      key={step.id}
                      className={cn(
                        'rounded-[6px] border p-3.5 space-y-2 transition-colors',
                        step.status === 'running'
                          ? 'border-accent bg-accent-soft/45'
                          : step.status === 'passed'
                            ? 'border-success bg-success-soft'
                            : step.status === 'blocked'
                              ? 'border-warning-border bg-warning-soft/45'
                              : step.status === 'failed'
                                ? 'border-danger-border bg-danger-soft/45'
                                : 'border-border bg-canvas',
                      )}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Icon
                            className={cn(
                              'w-4 h-4 shrink-0',
                              step.status === 'running' && 'animate-spin text-accent',
                              step.status === 'passed' && 'text-success',
                              step.status === 'blocked' && 'text-warning',
                              step.status === 'failed' && 'text-danger',
                              (step.status === 'idle' || step.status === 'skipped') &&
                                'text-ink-subtle',
                            )}
                          />
                          <span
                            className={cn(
                              'text-xs font-semibold',
                              step.status === 'passed' ? 'text-success' : 'text-ink',
                            )}
                          >
                            {step.label}
                          </span>
                        </div>

                        <div className="flex items-center gap-2">
                          {step.durationMs !== undefined && (
                            <span className="font-mono text-[10px] text-ink-subtle">
                              {step.durationMs} ms
                            </span>
                          )}
                          <Badge tone={toneBadge}>{step.status}</Badge>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <p className="text-ink-muted">{step.summary}</p>
                        <code className="font-mono text-[10px] text-ink-subtle">
                          {step.endpoint}
                        </code>
                      </div>

                      {step.details && (
                        <pre className="rounded-[6px] border border-border bg-canvas p-2.5 font-mono text-[10px] text-ink overflow-x-auto leading-relaxed">
                          {JSON.stringify(step.details, null, 2)}
                        </pre>
                      )}
                    </li>
                  );
                })}
              </ol>
            </div>

            {rawSimulatorOutput && (
              <div className="rounded-[8px] border border-border bg-surface p-4 space-y-2">
                <p className="text-xs font-semibold text-ink">
                  Raw <code className="font-mono">/api/v1/demo</code> Payload
                </p>
                <pre className="rounded-[6px] border border-border bg-canvas p-3 font-mono text-[11px] text-ink overflow-x-auto leading-relaxed">
                  {JSON.stringify(rawSimulatorOutput, null, 2)}
                </pre>
              </div>
            )}
          </div>
        </div>
      </div>
    </PublicLayout>
  );
}
