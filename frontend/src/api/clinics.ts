import { apiRequest, type RequestOptions } from '@/lib/apiClient';
import type {
  ClinicPublicResponse,
  DoctorPublicResponse,
  HealthLiveResponse,
  HealthReadyResponse,
  ServicePublicResponse,
} from '@/types/api';

// TODO: Backend does not expose GET /public/clinics list endpoint; seeded slugs are listed here.
export const FEATURED_CLINIC_SLUGS = ['smilecare-dental', 'harbour-family'] as const;

export const clinicsApi = {
  getBySlug: (slug: string, options?: RequestOptions) =>
    apiRequest<ClinicPublicResponse>(`/public/clinics/${encodeURIComponent(slug)}`, options),

  getDoctors: (slug: string, options?: RequestOptions) =>
    apiRequest<DoctorPublicResponse[]>(
      `/public/clinics/${encodeURIComponent(slug)}/doctors`,
      options,
    ),

  getServices: (slug: string, options?: RequestOptions) =>
    apiRequest<ServicePublicResponse[]>(
      `/public/clinics/${encodeURIComponent(slug)}/services`,
      options,
    ),

  healthLive: (options?: RequestOptions) =>
    apiRequest<HealthLiveResponse>('/health/live', options),

  healthReady: (options?: RequestOptions) =>
    apiRequest<HealthReadyResponse>('/health/ready', options),
};
