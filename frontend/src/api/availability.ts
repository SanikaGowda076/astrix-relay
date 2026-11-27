import { apiRequest, type RequestOptions } from '@/lib/apiClient';
import type {
  AlternativesSearchRequest,
  AlternativesSearchResponse,
  AvailabilitySearchRequest,
  AvailabilitySearchResponse,
} from '@/types/api';

export const availabilityApi = {
  search: (sessionId: string, payload: AvailabilitySearchRequest, options?: RequestOptions) =>
    apiRequest<AvailabilitySearchResponse>(
      `/booking-sessions/${encodeURIComponent(sessionId)}/availability`,
      {
        ...options,
        method: 'POST',
        body: payload,
      },
    ),

  alternatives: (
    sessionId: string,
    payload: AlternativesSearchRequest,
    options?: RequestOptions,
  ) =>
    apiRequest<AlternativesSearchResponse>(
      `/booking-sessions/${encodeURIComponent(sessionId)}/alternatives`,
      {
        ...options,
        method: 'POST',
        body: payload,
      },
    ),
};
