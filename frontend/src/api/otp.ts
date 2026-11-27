import { apiRequest, type RequestOptions } from '@/lib/apiClient';
import type {
  OtpSendRequest,
  OtpSendResponse,
  OtpVerifyRequest,
  OtpVerifyResponse,
} from '@/types/api';

export const otpApi = {
  request: (sessionId: string, payload: OtpSendRequest, options?: RequestOptions) =>
    apiRequest<OtpSendResponse>(`/booking-sessions/${encodeURIComponent(sessionId)}/otp/request`, {
      ...options,
      method: 'POST',
      body: payload,
    }),

  verify: (sessionId: string, payload: OtpVerifyRequest, options?: RequestOptions) =>
    apiRequest<OtpVerifyResponse>(`/booking-sessions/${encodeURIComponent(sessionId)}/otp/verify`, {
      ...options,
      method: 'POST',
      body: payload,
    }),
};
