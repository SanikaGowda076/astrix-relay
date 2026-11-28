import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Calendar, Clock, Globe, Mail, MapPin, Phone } from 'lucide-react';
import { PublicLayout } from '@/components/layout/PublicLayout';
import { Button } from '@/components/ui/Button';
import { Skeleton } from '@/components/ui/Skeleton';
import { FEATURED_CLINIC_SLUGS } from '@/api/clinics';
import {
  useClinicDoctorsQuery,
  useClinicQuery,
  useClinicServicesQuery,
} from '@/hooks/useClinics';
import { formatMoney } from '@/lib/format';

const CLINIC_DISPLAY_NAMES: Record<string, string> = {
  'smilecare-dental': 'SmileCare Dental',
  'harbour-family': 'Harbour Family',
};

const LANGUAGE_NAMES: Record<string, string> = {
  en: 'English',
  hi: 'Hindi',
  gu: 'Gujarati',
  kn: 'Kannada',
};

function formatLanguages(languages: string): string {
  return languages
    .split(',')
    .map((code) => code.trim())
    .filter(Boolean)
    .map((code) => LANGUAGE_NAMES[code.toLowerCase()] ?? code)
    .join(', ');
}

function getServiceMedia(
  clinicSlug: string,
  serviceName: string,
): { src: string; alt: string } {
  const isDental =
    clinicSlug.toLowerCase().includes('dental') ||
    /(dental|tooth|teeth|root|crown|clean)/i.test(serviceName);
  if (!isDental) {
    return { src: '/images/general-clinic.jpg', alt: 'General health consultation' };
  }
  if (/(clean|scaling|polish|hygiene)/i.test(serviceName)) {
    return { src: '/images/dental-care.jpg', alt: 'Comprehensive dental cleaning' };
  }
  return { src: '/images/dental-cleaning.jpg', alt: 'Root canal consultation and therapy' };
}

function getDoctorPhoto(clinicSlug: string, publicId: string, name: string, specialization: string): string {
  const pid = publicId.toLowerCase();
  const n = name.toLowerCase();
  if (pid.includes('aarav') || n.includes('aarav')) return '/images/doctor-aarav.jpg';
  if (pid.includes('ananya') || n.includes('ananya')) return '/images/doctor-ananya.jpg';
  if (pid.includes('vikram') || n.includes('vikram')) return '/images/doctor-vikram.jpg';
  const isDental =
    clinicSlug.toLowerCase().includes('dental') ||
    /(dent|ortho|endo|prostho)/i.test(specialization);
  return isDental ? '/images/doctor-aarav.jpg' : '/images/doctor-vikram.jpg';
}

export function ClinicPublic() {
  const { slug = FEATURED_CLINIC_SLUGS[0] } = useParams<{ slug: string }>();

  const clinicQuery = useClinicQuery(slug);
  const doctorsQuery = useClinicDoctorsQuery(slug);
  const servicesQuery = useClinicServicesQuery(slug);

  const clinic = clinicQuery.data;
  const doctors = doctorsQuery.data || [];
  const services = servicesQuery.data || [];
  const loading = clinicQuery.isLoading || doctorsQuery.isLoading || servicesQuery.isLoading;

  return (
    <PublicLayout pageTitle={clinic?.name || slug}>
      <div className="mx-auto max-w-6xl px-4 sm:px-6 py-8 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-muted hover:text-ink"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>All clinics</span>
          </Link>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="text-ink-subtle">Switch clinic:</span>
            {FEATURED_CLINIC_SLUGS.map((itemSlug) => (
              <Link
                key={itemSlug}
                to={`/clinics/${itemSlug}`}
                className={`rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${
                  itemSlug === slug
                    ? 'border-accent-border bg-[#DCEEF5] text-accent'
                    : 'border-border bg-surface backdrop-blur-[12px] text-ink-muted hover:text-ink hover:border-accent-border'
                }`}
              >
                {CLINIC_DISPLAY_NAMES[itemSlug] ?? itemSlug}
              </Link>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="space-y-4">
            <Skeleton className="h-36 w-full" />
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <Skeleton className="h-64 lg:col-span-7" />
              <Skeleton className="h-64 lg:col-span-5" />
            </div>
          </div>
        ) : clinicQuery.isError || !clinic ? (
          <div className="rounded-[14px] glass-surface p-8 space-y-3">
            <h1 className="font-serif text-xl font-semibold text-ink">
              Clinic &ldquo;{slug}&rdquo; not found
            </h1>
            <p className="text-xs text-ink-muted">
              {clinicQuery.error instanceof Error
                ? clinicQuery.error.message
                : 'Verify the clinic slug or ensure the backend API is running.'}
            </p>
            <Link to="/">
              <Button size="sm" variant="outline">
                Return home
              </Button>
            </Link>
          </div>
        ) : (
          <>
            {/* Clinic Details Header */}
            <section className="rounded-[14px] glass-surface p-6 flex flex-col md:flex-row md:items-center justify-between gap-6">
              <div className="flex items-start gap-4 min-w-0">
                <img
                  src={
                    clinic.slug.toLowerCase().includes('dental') ||
                    clinic.name.toLowerCase().includes('dental')
                      ? '/images/dental-clinic-interior.jpg'
                      : '/images/clinic-lounge.jpg'
                  }
                  alt={
                    clinic.slug.toLowerCase().includes('dental') ||
                    clinic.name.toLowerCase().includes('dental')
                      ? 'SmileCare dental clinic treatment room'
                      : 'Harbour Family clinic reception lounge'
                  }
                  className="hidden sm:block w-28 h-20 rounded-[14px] object-cover border border-border shrink-0"
                />
                <div className="space-y-2.5 min-w-0">
                  <div className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-muted">
                    <span className="h-2 w-2 rounded-full bg-success shrink-0" aria-hidden="true" />
                    <span>Open for booking</span>
                  </div>

                  <h1 className="font-serif text-2xl sm:text-3xl font-semibold text-ink">
                    {clinic.name}
                  </h1>

                  <div className="flex flex-wrap gap-x-5 gap-y-1.5 text-xs text-ink-muted">
                    {clinic.address && (
                      <span className="inline-flex items-start gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-accent shrink-0 mt-0.5" />
                        <span>{clinic.address}</span>
                      </span>
                    )}
                    <a
                      href={`tel:${clinic.contact_phone.replace(/\s+/g, '')}`}
                      className="inline-flex items-center gap-1.5 hover:text-accent hover:underline underline-offset-4"
                    >
                      <Phone className="w-3.5 h-3.5 text-accent shrink-0" />
                      <span>{clinic.contact_phone}</span>
                    </a>
                    <a
                      href={`mailto:${clinic.contact_email}`}
                      className="inline-flex items-center gap-1.5 hover:text-accent hover:underline underline-offset-4"
                    >
                      <Mail className="w-3.5 h-3.5 text-accent shrink-0" />
                      <span>{clinic.contact_email}</span>
                    </a>
                  </div>
                </div>
              </div>

              <Link to={`/book/${clinic.slug}`} className="shrink-0">
                <Button size="lg" iconLeft={<Calendar className="w-4 h-4" />}>
                  Book an appointment
                </Button>
              </Link>
            </section>

            {/* Services Catalog & Doctors */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <section className="lg:col-span-7 space-y-3">
                <h2 className="font-serif text-lg font-semibold text-ink">Services Catalog</h2>

                {services.length === 0 ? (
                  <div className="rounded-[14px] glass-surface p-5 text-xs text-ink-muted">
                    No active services published for this clinic.
                  </div>
                ) : (
                  <div className="divide-y divide-divider rounded-[14px] glass-surface overflow-hidden">
                    {services.map((srv) => {
                      const srvMedia = getServiceMedia(clinic.slug, srv.name);
                      return (
                        <div
                          key={srv.id}
                          className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                        >
                          <div className="flex items-start gap-3 min-w-0">
                            <img
                              src={srvMedia.src}
                              alt={srvMedia.alt}
                              className="w-14 h-14 rounded-[14px] object-cover object-top border border-border shrink-0"
                            />
                            <div className="space-y-1 min-w-0">
                              <h3 className="text-sm font-semibold text-ink">{srv.name}</h3>
                              {srv.description && (
                                <p className="text-xs text-ink-muted leading-relaxed">
                                  {srv.description}
                                </p>
                              )}
                              <p className="text-xs text-ink-subtle inline-flex items-center gap-1 pt-0.5">
                                <Clock className="w-3 h-3 text-accent" />
                                <span>{srv.duration_minutes} minutes</span>
                              </p>
                            </div>
                          </div>

                          <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2 shrink-0">
                            <span className="text-base font-semibold text-ink">
                              {formatMoney(srv.price_minor, srv.currency)}
                            </span>
                            <Link to={`/book/${clinic.slug}?service=${encodeURIComponent(srv.id)}`}>
                              <Button size="sm">Book service</Button>
                            </Link>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>

              <section className="lg:col-span-5 space-y-3">
                <h2 className="font-serif text-lg font-semibold text-ink">Clinicians</h2>

                {doctors.length === 0 ? (
                  <div className="rounded-[14px] glass-surface p-5 text-xs text-ink-muted">
                    No clinicians listed.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {doctors.map((doc) => {
                      const docPhoto = getDoctorPhoto(
                        clinic.slug,
                        doc.public_id,
                        doc.name,
                        doc.specialization,
                      );
                      return (
                        <div
                          key={doc.id}
                          className="rounded-[14px] glass-surface p-4 space-y-2"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div className="flex items-start gap-2.5">
                              <img
                                src={docPhoto}
                                alt={`${doc.name} — ${doc.specialization}`}
                                className="h-10 w-10 rounded-[14px] object-cover object-top ring-1 ring-accent shrink-0"
                              />
                              <div>
                                <h3 className="text-sm font-semibold text-ink">{doc.name}</h3>
                                <p className="text-xs text-accent font-medium">
                                  {doc.specialization}
                                </p>
                              </div>
                            </div>
                            {doc.languages && (
                              <span className="inline-flex items-center gap-1.5 text-xs text-ink-subtle">
                                <Globe className="w-3.5 h-3.5 shrink-0" />
                                <span>{formatLanguages(doc.languages)}</span>
                              </span>
                            )}
                          </div>
                          {doc.bio && (
                            <p className="text-xs text-ink-muted leading-relaxed">{doc.bio}</p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            </div>
          </>
        )}
      </div>
    </PublicLayout>
  );
}
