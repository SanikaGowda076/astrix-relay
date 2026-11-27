import { apiRequest, type RequestOptions } from '@/lib/apiClient';
import type {
  BookingSessionCreateRequest,
  BookingSessionResponse,
  ConsentResponse,
  HoldReleaseResponse,
  HoldResponse,
  MessageRequest,
  MessageResponse,
} from '@/types/api';

export const bookingSessionsApi = {
  create: (payload: BookingSessionCreateRequest, options?: RequestOptions) =>
    apiRequest<BookingSessionResponse>('/booking-sessions', {
      ...options,
      method: 'POST',
      body: payload,
    }),

  get: (sessionId: string, options?: RequestOptions) =>
    apiRequest<BookingSessionResponse>(
      `/booking-sessions/${encodeURIComponent(sessionId)}`,
      options,
    ),

  consent: (
    sessionId: string,
    consentType = 'booking_terms_and_data_privacy',
    options?: RequestOptions,
  ) =>
    apiRequest<ConsentResponse>(`/booking-sessions/${encodeURIComponent(sessionId)}/consent`, {
      ...options,
      method: 'POST',
      body: { consent_type: consentType },
    }),

  sendMessage: (sessionId: string, payload: MessageRequest, options?: RequestOptions) =>
    apiRequest<MessageResponse>(`/booking-sessions/${encodeURIComponent(sessionId)}/messages`, {
      ...options,
      method: 'POST',
      body: payload,
    }),

  createHold: (sessionId: string, slotToken: string, options?: RequestOptions) =>
    apiRequest<HoldResponse>(`/booking-sessions/${encodeURIComponent(sessionId)}/holds`, {
      ...options,
      method: 'POST',
      body: { slot_token: slotToken },
    }),

  releaseHold: (sessionId: string, holdId: string, options?: RequestOptions) =>
    apiRequest<HoldReleaseResponse>(
      `/booking-sessions/${encodeURIComponent(sessionId)}/holds/${encodeURIComponent(holdId)}`,
      { ...options, method: 'DELETE' },
    ),

  // TODO: Backend does not yet expose an endpoint to approve FlexMap BookingConstraintVersion by approval_token.
};
