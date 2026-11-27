import { useQuery } from '@tanstack/react-query';
import { clinicsApi } from '@/api/clinics';

const CATALOG_STALE_MS = 10 * 60 * 1000;

export const clinicKeys = {
  detail: (slug: string) => ['clinics', slug] as const,
  doctors: (slug: string) => ['clinics', slug, 'doctors'] as const,
  services: (slug: string) => ['clinics', slug, 'services'] as const,
  healthReady: ['health', 'ready'] as const,
};

export function useClinicQuery(slug?: string) {
  return useQuery({
    queryKey: clinicKeys.detail(slug || ''),
    queryFn: () => clinicsApi.getBySlug(slug!),
    enabled: Boolean(slug),
    staleTime: CATALOG_STALE_MS,
  });
}

export function useClinicDoctorsQuery(slug?: string) {
  return useQuery({
    queryKey: clinicKeys.doctors(slug || ''),
    queryFn: () => clinicsApi.getDoctors(slug!),
    enabled: Boolean(slug),
    staleTime: CATALOG_STALE_MS,
  });
}

export function useClinicServicesQuery(slug?: string) {
  return useQuery({
    queryKey: clinicKeys.services(slug || ''),
    queryFn: () => clinicsApi.getServices(slug!),
    enabled: Boolean(slug),
    staleTime: CATALOG_STALE_MS,
  });
}

export function useHealthReadyQuery() {
  return useQuery({
    queryKey: clinicKeys.healthReady,
    queryFn: () => clinicsApi.healthReady(),
    staleTime: 30 * 1000,
  });
}
