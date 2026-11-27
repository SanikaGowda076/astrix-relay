import { API_BASE_URL, apiRequest, type RequestOptions } from '@/lib/apiClient';
import type {
  AppointmentDetailResponse,
  AppointmentHistoryEvent,
  CancellationExecuteResponse,
  CancellationQuoteResponse,
  HandoffResponse,
  RecoveryOfferAcceptResponse,
  RecoveryOfferResponse,
  RescheduleExecuteResponse,
  RescheduleQuoteResponse,
} from '@/types/api';

export const appointmentsApi = {
  get: (publicId: string, options?: RequestOptions) =>
    apiRequest<AppointmentDetailResponse>(
      `/appointments/${encodeURIComponent(publicId)}`,
      options,
    ),

  rescheduleQuote: (publicId: string, newSlotToken: string, options?: RequestOptions) =>
    apiRequest<RescheduleQuoteResponse>(
      `/appointments/${encodeURIComponent(publicId)}/reschedule-quotes`,
      {
        ...options,
        method: 'POST',
        body: { new_slot_token: newSlotToken },
      },
    ),

  reschedule: (publicId: string, newSlotToken: string, options?: RequestOptions) =>
    apiRequest<RescheduleExecuteResponse>(
      `/appointments/${encodeURIComponent(publicId)}/reschedule`,
      {
        ...options,
        method: 'POST',
        body: { new_slot_token: newSlotToken },
      },
    ),

  cancellationQuote: (publicId: string, options?: RequestOptions) =>
    apiRequest<CancellationQuoteResponse>(
      `/appointments/${encodeURIComponent(publicId)}/cancellation-quotes`,
      { ...options, method: 'POST' },
    ),

  cancel: (publicId: string, reason?: string, options?: RequestOptions) =>
    apiRequest<CancellationExecuteResponse>(
      `/appointments/${encodeURIComponent(publicId)}/cancel`,
      {
        ...options,
        method: 'POST',
        body: { reason: reason || 'Patient requested cancellation' },
      },
    ),

  history: (publicId: string, options?: RequestOptions) =>
    apiRequest<AppointmentHistoryEvent[]>(
      `/appointments/${encodeURIComponent(publicId)}/history`,
      options,
    ),

  recoveryOffers: (publicId: string, options?: RequestOptions) =>
    apiRequest<RecoveryOfferResponse[]>(
      `/appointments/${encodeURIComponent(publicId)}/recovery-offers`,
      options,
    ),

  acceptRecoveryOffer: (publicId: string, offerId: string, options?: RequestOptions) =>
    apiRequest<RecoveryOfferAcceptResponse>(
      `/appointments/${encodeURIComponent(publicId)}/recovery-offers/${encodeURIComponent(offerId)}/accept`,
      { ...options, method: 'POST' },
    ),

  handoff: (publicId: string, reason?: string, options?: RequestOptions) =>
    apiRequest<HandoffResponse>(`/appointments/${encodeURIComponent(publicId)}/handoff`, {
      ...options,
      method: 'POST',
      body: { reason: reason || 'Patient escalated via widget.' },
    }),

  calendarIcsUrl: (publicId: string) =>
    `${API_BASE_URL}/appointments/${encodeURIComponent(publicId)}/calendar.ics`,

  // TODO: Backend appointments.py does not expose a patient-scoped list endpoint
  // (e.g. GET /appointments?mobile=...) yet; MyAppointments resolves known public_ids after OTP verification.
};
