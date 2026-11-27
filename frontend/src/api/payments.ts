import { apiRequest, type RequestOptions } from '@/lib/apiClient';
import type {
  CheckoutVerificationRequest,
  CheckoutVerificationResponse,
  PaymentOrderResponse,
  PaymentStatusResponse,
} from '@/types/api';

export const paymentsApi = {
  createOrder: (sessionId: string, options?: RequestOptions) =>
    apiRequest<PaymentOrderResponse>(
      `/booking-sessions/${encodeURIComponent(sessionId)}/payment-orders`,
      { ...options, method: 'POST' },
    ),

  getStatus: (sessionId: string, options?: RequestOptions) =>
    apiRequest<PaymentStatusResponse>(
      `/booking-sessions/${encodeURIComponent(sessionId)}/payment-status`,
      options,
    ),

  verifyCheckout: (payload: CheckoutVerificationRequest, options?: RequestOptions) =>
    apiRequest<CheckoutVerificationResponse>('/payments/checkout-verification', {
      ...options,
      method: 'POST',
      body: payload,
    }),
};
