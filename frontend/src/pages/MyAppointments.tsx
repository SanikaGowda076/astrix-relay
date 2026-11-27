import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, History, Lock, Plus, ShieldCheck } from 'lucide-react';
import { PublicLayout } from '@/components/layout/PublicLayout';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Badge } from '@/components/ui/Badge';
import { Tabs } from '@/components/ui/Tabs';
import { Skeleton } from '@/components/ui/Skeleton';
import { useToast } from '@/components/ui/Toast';
import { OtpDialog } from '@/components/identity/OtpDialog';
import { AppointmentCard } from '@/components/appointments/AppointmentCard';
import { PolicyNote } from '@/components/appointments/PolicyNote';
import { RescheduleDialog } from '@/components/appointments/RescheduleDialog';
import { CancelDialog } from '@/components/appointments/CancelDialog';
import { appointmentsApi } from '@/api/appointments';
import { bookingSessionsApi } from '@/api/bookingSessions';
import { FEATURED_CLINIC_SLUGS } from '@/api/clinics';
import {
  useAcceptRecoveryOfferMutation,
  useAppointmentHandoffMutation,
  useAppointmentHistoryQuery,
  useRecoveryOffersQuery,
} from '@/hooks/useAppointments';
import { formatDateTime } from '@/lib/format';
import type { AppointmentDetailResponse } from '@/types/api';

const RECENT_KEY = 'astrix_recent_appointments';
const VERIFIED_SESSION_KEY = 'astrix_verified_lookup_session';

function matchesFilter(status: string, tab: string): boolean {
  const s = status.toUpperCase();
  if (tab === 'all') return true;
  if (tab === 'upcoming') return s === 'CONFIRMED';
  if (tab === 'rescheduled') return s === 'RESCHEDULED';
  if (tab === 'completed') return s === 'COMPLETED';
  if (tab === 'cancelled') return s === 'CANCELLED';
  return true;
}

export function MyAppointments() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { pushToast } = useToast();

  // OTP Verification Gate for Patient Lookup
  const [clinicSlug, setClinicSlug] = useState<string>(FEATURED_CLINIC_SLUGS[0]);
  const [lookupSessionId, setLookupSessionId] = useState<string | null>(() =>
    sessionStorage.getItem(VERIFIED_SESSION_KEY),
  );
  const [isOtpVerified, setIsOtpVerified] = useState<boolean>(false);
  const [verifiedMobile, setVerifiedMobile] = useState<string | null>(null);
  const [otpOpen, setOtpOpen] = useState(false);
  const [preparingOtp, setPreparingOtp] = useState(false);

  // Known appointment public IDs (seed from URL ?id=... + localStorage)
  const [appointmentIds, setAppointmentIds] = useState<string[]>(() => {
    const fromUrl = searchParams.get('id');
    try {
      const raw = localStorage.getItem(RECENT_KEY);
      const stored: string[] = raw ? JSON.parse(raw) : [];
      return Array.from(new Set([...(fromUrl ? [fromUrl] : []), ...stored]));
    } catch {
      return fromUrl ? [fromUrl] : [];
    }
  });
  const [addIdInput, setAddIdInput] = useState('');
  const [statusTab, setStatusTab] = useState('all');

  const [appointments, setAppointments] = useState<AppointmentDetailResponse[]>([]);
  const [loadingList, setLoadingList] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(searchParams.get('id'));
  const [rescheduleTarget, setRescheduleTarget] = useState<AppointmentDetailResponse | null>(null);
  const [cancelTarget, setCancelTarget] = useState<AppointmentDetailResponse | null>(null);

  // Rehydrate existing verified lookup session if present
  useEffect(() => {
    if (!lookupSessionId) return;
    bookingSessionsApi
      .get(lookupSessionId, { silentError: true })
      .then((ses) => {
        if (ses.is_identity_verified) {
          setIsOtpVerified(true);
          setVerifiedMobile(ses.patient_mobile || null);
        }
      })
      .catch(() => {
        sessionStorage.removeItem(VERIFIED_SESSION_KEY);
        setLookupSessionId(null);
      });
  }, [lookupSessionId]);

  const fetchAllAppointments = useCallback(async (ids: string[]) => {
    if (ids.length === 0) {
      setAppointments([]);
      return;
    }
    setLoadingList(true);
    try {
      const results = await Promise.all(
        ids.map((id) => appointmentsApi.get(id, { silentError: true }).catch(() => null)),
      );
      const valid = results.filter(Boolean) as AppointmentDetailResponse[];
      setAppointments(valid);
      if (valid.length > 0 && !selectedId) {
        setSelectedId(valid[0].public_id);
      }
    } finally {
      setLoadingList(false);
    }
  }, [selectedId]);

  useEffect(() => {
    if (isOtpVerified) {
      fetchAllAppointments(appointmentIds);
    }
  }, [isOtpVerified, appointmentIds, fetchAllAppointments]);

  const handleStartOtpLookup = async () => {
    setPreparingOtp(true);
    try {
      const ses = await bookingSessionsApi.create({ clinic_slug: clinicSlug, channel: 'web_widget' });
      await bookingSessionsApi.consent(ses.id);
      setLookupSessionId(ses.id);
      setOtpOpen(true);
    } finally {
      setPreparingOtp(false);
    }
  };

  const handleAddAppointmentId = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = addIdInput.trim();
    if (!trimmed) return;
    try {
      const apt = await appointmentsApi.get(trimmed);
      setAddIdInput('');
      setAppointmentIds((prev) => {
        const next = Array.from(new Set([apt.public_id, ...prev])).slice(0, 15);
        localStorage.setItem(RECENT_KEY, JSON.stringify(next));
        return next;
      });
      setSelectedId(apt.public_id);
      setSearchParams({ id: apt.public_id }, { replace: true });
    } catch {
      // error toast handled by apiClient
    }
  };

  const filteredAppointments = useMemo(
    () => appointments.filter((a) => matchesFilter(a.status, statusTab)),
    [appointments, statusTab],
  );

  const selectedAppointment =
    appointments.find((a) => a.public_id === selectedId) || filteredAppointments[0] || null;

  const historyQuery = useAppointmentHistoryQuery(
    isOtpVerified && selectedAppointment ? selectedAppointment.public_id : undefined,
  );
  const offersQuery = useRecoveryOffersQuery(
    isOtpVerified && selectedAppointment ? selectedAppointment.public_id : undefined,
  );
  const acceptOfferMutation = useAcceptRecoveryOfferMutation(selectedAppointment?.public_id || '');
  const handoffMutation = useAppointmentHandoffMutation(selectedAppointment?.public_id || '');

  return (
    <PublicLayout pageTitle="My Appointments">
      <div className="mx-auto max-w-5xl px-4 sm:px-6 py-10 space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="font-serif text-2xl sm:text-3xl font-semibold text-ink">
              My Appointments
            </h1>
            <p className="text-sm text-ink-muted mt-1">
              Verify your mobile via OTP to view, reschedule, or cancel your appointments.
            </p>
          </div>

          {isOtpVerified && (
            <Badge tone="success" dot>
              Verified {verifiedMobile || 'Patient'}
            </Badge>
          )}
        </div>

        {/* OTP Verification Gate */}
        {!isOtpVerified ? (
          <div className="rounded-[8px] border border-border bg-surface p-6 max-w-xl space-y-4">
            <div className="flex items-start gap-3">
              <div className="h-9 w-9 rounded-[6px] border border-accent-border bg-accent-soft text-accent flex items-center justify-center shrink-0">
                <Lock className="w-4 h-4" />
              </div>
              <div>
                <h2 className="font-serif text-lg font-semibold text-ink">
                  Verify mobile identity to unlock appointments
                </h2>
                <p className="text-xs text-ink-muted mt-0.5 leading-relaxed">
                  Select the clinic you booked with and verify a 6-digit SMS code before managing
                  appointments or requesting refunds.
                </p>
              </div>
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-medium text-ink">Clinic</label>
              <select
                value={clinicSlug}
                onChange={(e) => setClinicSlug(e.target.value)}
                className="w-full h-9 rounded-[6px] border border-border-strong bg-surface px-3 text-sm text-ink focus:outline-none focus:border-accent"
              >
                <option value="smilecare-dental">SmileCare Dental Clinic</option>
                <option value="harbour-family">Harbour Family Clinic</option>
              </select>
            </div>

            <Button
              loading={preparingOtp}
              onClick={handleStartOtpLookup}
              iconLeft={<ShieldCheck className="w-4 h-4" />}
            >
              Verify with 6-Digit OTP
            </Button>
          </div>
        ) : (
          <div className="space-y-5">
            {/* Lookup Reference & Filter Bar */}
            <div className="rounded-[8px] border border-border bg-surface p-4 space-y-3">
              <form
                onSubmit={handleAddAppointmentId}
                className="flex flex-col sm:flex-row gap-2.5 items-end"
              >
                <Input
                  label="Add / Lookup Appointment Reference"
                  placeholder="Enter reference ID (e.g. apt_1234abcd)"
                  value={addIdInput}
                  onChange={(e) => setAddIdInput(e.target.value)}
                  className="font-mono"
                />
                <Button
                  type="submit"
                  variant="secondary"
                  disabled={!addIdInput.trim()}
                  iconLeft={<Plus className="w-3.5 h-3.5" />}
                  className="shrink-0"
                >
                  Load Reference
                </Button>
              </form>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <Tabs
                  variant="segmented"
                  activeId={statusTab}
                  onChange={setStatusTab}
                  tabs={[
                    { id: 'all', label: 'All', badge: appointments.length },
                    {
                      id: 'upcoming',
                      label: 'Upcoming',
                      badge: appointments.filter((a) => a.status.toUpperCase() === 'CONFIRMED').length,
                    },
                    {
                      id: 'rescheduled',
                      label: 'Rescheduled',
                      badge: appointments.filter((a) => a.status.toUpperCase() === 'RESCHEDULED').length,
                    },
                    {
                      id: 'completed',
                      label: 'Completed',
                      badge: appointments.filter((a) => a.status.toUpperCase() === 'COMPLETED').length,
                    },
                    {
                      id: 'cancelled',
                      label: 'Cancelled',
                      badge: appointments.filter((a) => a.status.toUpperCase() === 'CANCELLED').length,
                    },
                  ]}
                />
              </div>
            </div>

            {loadingList ? (
              <div className="space-y-3">
                <Skeleton className="h-44 w-full" />
                <Skeleton className="h-44 w-full" />
              </div>
            ) : filteredAppointments.length === 0 ? (
              <div className="rounded-[8px] border border-dashed border-border-strong bg-surface p-8 text-center space-y-2">
                <p className="text-sm font-medium text-ink">No appointments match this view</p>
                <p className="text-xs text-ink-muted">
                  Book a new appointment or enter an existing <code className="font-mono">apt_...</code>{' '}
                  reference ID above.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                {/* List of AppointmentCards */}
                <div className="lg:col-span-7 space-y-3">
                  {filteredAppointments.map((apt) => (
                    <AppointmentCard
                      key={apt.public_id}
                      appointment={apt}
                      isSelected={selectedAppointment?.public_id === apt.public_id}
                      onInspect={() => {
                        setSelectedId(apt.public_id);
                        setSearchParams({ id: apt.public_id }, { replace: true });
                      }}
                      onReschedule={() => setRescheduleTarget(apt)}
                      onCancel={() => setCancelTarget(apt)}
                      onEscalate={async () => {
                        setSelectedId(apt.public_id);
                        const res = await handoffMutation.mutateAsync(
                          'Patient requested clinic staff assistance via My Appointments.',
                        );
                        pushToast({
                          title: 'Staff help requested',
                          description: `Ticket ${res.task_id} opened for clinic team.`,
                          tone: 'success',
                        });
                      }}
                    />
                  ))}
                </div>

                {/* Selected Appointment Policy, Recovery Offers & Audit History */}
                {selectedAppointment && (
                  <div className="lg:col-span-5 space-y-4">
                    <PolicyNote />

                    {(offersQuery.data || []).length > 0 && (
                      <div className="rounded-[8px] border border-warning-border bg-warning-soft p-4 space-y-3">
                        <div className="flex items-start gap-2">
                          <AlertTriangle className="w-4 h-4 text-warning shrink-0 mt-0.5" />
                          <div>
                            <h2 className="text-xs font-semibold text-ink">
                              Doctor Unavailability Rescue Offer
                            </h2>
                            <p className="text-[11px] text-ink-muted mt-0.5">
                              Approve the replacement slot at zero additional fee.
                            </p>
                          </div>
                        </div>

                        {(offersQuery.data || []).map((offer) => (
                          <div
                            key={offer.offer_id}
                            className="rounded-[6px] border border-border bg-surface p-3 flex items-center justify-between gap-2 text-xs"
                          >
                            <div>
                              <p className="font-medium text-ink">
                                {formatDateTime(offer.proposed_start_time)}
                              </p>
                              <p className="text-[11px] text-ink-subtle">
                                Expires {formatDateTime(offer.expires_at)}
                              </p>
                            </div>
                            <Button
                              size="sm"
                              loading={acceptOfferMutation.isPending}
                              onClick={async () => {
                                await acceptOfferMutation.mutateAsync(offer.offer_id);
                                pushToast({
                                  title: 'Recovery offer accepted',
                                  tone: 'success',
                                });
                                await fetchAllAppointments(appointmentIds);
                              }}
                              iconLeft={<CheckCircle2 className="w-3.5 h-3.5" />}
                            >
                              Accept
                            </Button>
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="rounded-[8px] border border-border bg-surface p-4 space-y-3">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <History className="w-4 h-4 text-accent" />
                          <h2 className="font-serif text-base font-semibold text-ink">
                            Audit History
                          </h2>
                        </div>
                        <span className="font-mono text-[11px] text-ink-subtle">
                          {selectedAppointment.public_id}
                        </span>
                      </div>

                      {historyQuery.isLoading ? (
                        <Skeleton className="h-20 w-full" />
                      ) : (historyQuery.data || []).length === 0 ? (
                        <p className="text-xs text-ink-muted">No recorded lifecycle events yet.</p>
                      ) : (
                        <div className="space-y-2 max-h-64 overflow-y-auto scrollbar-thin">
                          {(historyQuery.data || []).map((ev, idx) => (
                            <div
                              key={`${ev.created_at}-${idx}`}
                              className="rounded-[6px] border border-border bg-canvas p-2.5 text-xs space-y-1"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <Badge tone="neutral">{ev.event_type}</Badge>
                                <span className="font-mono text-[10px] text-ink-subtle">
                                  {formatDateTime(ev.created_at)}
                                </span>
                              </div>
                              {ev.details && <p className="text-ink-muted">{ev.details}</p>}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {lookupSessionId && (
        <OtpDialog
          open={otpOpen}
          onClose={() => setOtpOpen(false)}
          sessionId={lookupSessionId}
          onVerified={async () => {
            const ses = await bookingSessionsApi.get(lookupSessionId);
            sessionStorage.setItem(VERIFIED_SESSION_KEY, lookupSessionId);
            setIsOtpVerified(true);
            setVerifiedMobile(ses.patient_mobile || null);
            pushToast({ title: 'Mobile identity verified', tone: 'success' });
          }}
        />
      )}

      {rescheduleTarget && (
        <RescheduleDialog
          open={Boolean(rescheduleTarget)}
          onClose={() => setRescheduleTarget(null)}
          appointmentPublicId={rescheduleTarget.public_id}
          serviceName={rescheduleTarget.service_name}
          onRescheduled={() => fetchAllAppointments(appointmentIds)}
        />
      )}

      {cancelTarget && (
        <CancelDialog
          open={Boolean(cancelTarget)}
          onClose={() => setCancelTarget(null)}
          appointmentPublicId={cancelTarget.public_id}
          onCancelled={() => fetchAllAppointments(appointmentIds)}
        />
      )}
    </PublicLayout>
  );
}
