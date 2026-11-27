import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Calendar,
  CheckCircle2,
  FlaskConical,
  MapPin,
  Phone,
  ShieldAlert,
} from 'lucide-react';
import { PublicLayout } from '@/components/layout/PublicLayout';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Skeleton } from '@/components/ui/Skeleton';
import { FEATURED_CLINIC_SLUGS } from '@/api/clinics';
import { useClinicQuery } from '@/hooks/useClinics';
import type { ClinicPublicResponse } from '@/types/api';

const FLOW_STEPS = [
  {
    step: '01',
    name: 'Share what you need',
    detail:
      'Describe the service, preferred doctor, day, or budget in plain words.',
  },
  {
    step: '02',
    name: 'Pick or adjust a time',
    detail:
      'Browse real openings or nearby alternatives and hold your slot for 15 minutes.',
  },
  {
    step: '03',
    name: 'Verify & pay safely',
    detail:
      'Confirm your phone number with a 6-digit code before completing checkout.',
  },
  {
    step: '04',
    name: 'Get your invite',
    detail:
      'Receive your booking reference and add the visit straight to your calendar.',
  },
] as const;

export function Landing() {
  const smilecare = useClinicQuery(FEATURED_CLINIC_SLUGS[0]);
  const harbour = useClinicQuery(FEATURED_CLINIC_SLUGS[1]);

  const clinics = [smilecare.data, harbour.data].filter(
    (c): c is ClinicPublicResponse => Boolean(c),
  );
  const loadingClinics = smilecare.isLoading || harbour.isLoading;

  return (
    <PublicLayout pageTitle="Clinic Appointment Booking">
      <section className="border-b border-border bg-surface">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 py-12 sm:py-16 grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
          <div className="lg:col-span-7 space-y-5">
            <Badge tone="accent" dot>
              Clinic appointment assistant
            </Badge>

            <h1 className="font-serif text-3xl sm:text-4xl font-semibold text-ink leading-[1.15]">
              Add an AI booking desk without replacing your clinic calendar.
            </h1>

            <p className="text-sm sm:text-base text-ink-muted max-w-xl leading-relaxed">
              Astrix Relay connects directly to your existing clinic schedule. Patients ask for a
              visit in plain language, confirm any change in time or doctor, verify their mobile
              number, and pay only while their chosen slot is held.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link to="/clinics/smilecare-dental">
                <Button size="lg" iconRight={<ArrowRight className="w-4 h-4" />}>
                  Browse Clinics
                </Button>
              </Link>
              <Link to="/demo">
                <Button size="lg" variant="outline" iconLeft={<FlaskConical className="w-4 h-4" />}>
                  Try the live demo
                </Button>
              </Link>
            </div>
          </div>

          <div className="lg:col-span-5 rounded-[12px] border border-border bg-canvas p-5 space-y-3 shadow-card">
            <div className="flex items-center justify-between border-b border-border pb-2.5">
              <span className="text-xs font-semibold text-ink">Protected at every step</span>
              <span className="text-[11px] font-medium text-ink-subtle">Always verified</span>
            </div>

            <ul className="space-y-2.5 text-xs text-ink-muted">
              <li className="flex items-start gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-accent shrink-0 mt-0.5" />
                <span>
                  <strong className="font-medium text-ink">No calendar migration:</strong> busy
                  times and confirmed visits stay in sync with your clinic schedule automatically.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-accent shrink-0 mt-0.5" />
                <span>
                  <strong className="font-medium text-ink">Locked fees and times:</strong> visit
                  pricing and duration are verified at booking so totals never change unexpectedly.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <ShieldAlert className="w-3.5 h-3.5 text-warning shrink-0 mt-0.5" />
                <span>
                  <strong className="font-medium text-ink">Safe recovery when plans change:</strong>{' '}
                  if a doctor goes on emergency leave or a slot expires, patients receive clear
                  rebooking options or staff help.
                </span>
              </li>
            </ul>

            <img
              src="/images/dentist-patient.jpg"
              alt="Dentist consulting with a patient in a bright clinic"
              className="w-full h-32 object-cover object-top rounded-[10px] border border-border"
            />
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 sm:px-6 py-12 border-b border-border">
        <div className="max-w-xl mb-7 space-y-1.5">
          <h2 className="font-serif text-2xl font-semibold text-ink">How it works</h2>
          <p className="text-sm text-ink-muted">
            Four clear steps from first message to a confirmed appointment.
          </p>
        </div>

        <ol className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {FLOW_STEPS.map((item) => (
            <li
              key={item.step}
              className="rounded-[12px] border border-border bg-surface p-4 flex flex-col gap-2.5 shadow-card"
            >
              <span className="self-start font-mono text-xs font-semibold text-accent bg-accent-soft border border-accent-border rounded-[10px] px-2 py-0.5">
                {item.step}
              </span>
              <div className="space-y-1">
                <h3 className="font-serif text-base font-semibold text-ink">{item.name}</h3>
                <p className="text-xs text-ink-muted leading-relaxed">{item.detail}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section className="mx-auto max-w-6xl px-4 sm:px-6 py-12 space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-1">
            <h2 className="font-serif text-2xl font-semibold text-ink">Connected Clinics</h2>
            <p className="text-sm text-ink-muted">
              Choose a clinic to check open times, view fees, or book an appointment.
            </p>
          </div>
          <Link
            to="/demo"
            className="text-xs font-medium text-accent hover:underline underline-offset-4 inline-flex items-center gap-1"
          >
            <span>Try the live demo</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        {loadingClinics ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <Skeleton className="h-44" />
            <Skeleton className="h-44" />
          </div>
        ) : clinics.length === 0 ? (
          <div className="rounded-[8px] border border-border bg-surface p-6 text-xs text-ink-muted">
            Clinics are currently unavailable. Please check that the booking service is running and
            reload this page.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {clinics.map((clinic) => {
              const isDental =
                clinic.slug.toLowerCase().includes('dental') ||
                clinic.name.toLowerCase().includes('dental');
              const photoSrc = isDental
                ? '/images/dental-clinic-interior.jpg'
                : '/images/general-clinic.jpg';
              const photoAlt = isDental
                ? 'Clean modern dental clinic interior'
                : 'General medical clinic consultation room';

              return (
                <div
                  key={clinic.id}
                  className="rounded-[12px] border border-border bg-surface p-5 flex flex-col justify-between gap-4 shadow-card"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[11px] text-ink-subtle">{clinic.slug}</span>
                      <Badge tone="neutral">{clinic.timezone}</Badge>
                    </div>
                    <div className="flex items-start justify-between gap-3">
                      <div className="space-y-2 min-w-0">
                        <h3 className="font-serif text-xl font-semibold text-ink">{clinic.name}</h3>
                        {clinic.address && (
                          <p className="text-xs text-ink-muted flex items-start gap-1.5">
                            <MapPin className="w-3.5 h-3.5 text-accent shrink-0 mt-0.5" />
                            <span>{clinic.address}</span>
                          </p>
                        )}
                      </div>
                      <img
                        src={photoSrc}
                        alt={photoAlt}
                        className="w-24 h-16 object-cover rounded-[10px] border border-border shrink-0"
                      />
                    </div>
                    <p className="text-xs text-ink-muted flex items-center gap-1.5">
                      <Phone className="w-3.5 h-3.5 text-ink-subtle shrink-0" />
                      <span>
                        {clinic.contact_phone} · {clinic.contact_email}
                      </span>
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-border">
                    <Link to={`/book/${clinic.slug}`}>
                      <Button size="sm" iconLeft={<Calendar className="w-3.5 h-3.5" />}>
                        Book an appointment
                      </Button>
                    </Link>
                    <Link to={`/clinics/${clinic.slug}`}>
                      <Button size="sm" variant="outline">
                        View services &amp; doctors
                      </Button>
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </PublicLayout>
  );
}
