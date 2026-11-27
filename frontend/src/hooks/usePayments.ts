import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { paymentsApi } from '@/api/payments';
import { bookingSessionKeys } from './useBookingSession';
import type { CheckoutVerificationRequest } from '@/types/api';

export const paymentKeys = {
  status: (sessionId: string) => ['booking-session', sessionId, 'payment-status'] as const,
};

export function usePaymentStatusQuery(sessionId?: string) {
  return useQuery({
    queryKey: paymentKeys.status(sessionId || ''),
    queryFn: () => paymentsApi.getStatus(sessionId!),
    enabled: Boolean(sessionId),
    staleTime: 15 * 1000,
  });
}

export function useCreatePaymentOrderMutation(sessionId?: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => {
      if (!sessionId) throw new Error('No active booking session');
      return paymentsApi.createOrder(sessionId);
    },
    onSuccess: () => {
      if (sessionId) {
        queryClient.invalidateQueries({ queryKey: bookingSessionKeys.detail(sessionId) });
        queryClient.invalidateQueries({ queryKey: paymentKeys.status(sessionId) });
      }
    },
  });
}

export function useVerifyCheckoutMutation(sessionId?: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: CheckoutVerificationRequest) => paymentsApi.verifyCheckout(payload),
    onSuccess: () => {
      if (sessionId) {
        queryClient.invalidateQueries({ queryKey: bookingSessionKeys.detail(sessionId) });
        queryClient.invalidateQueries({ queryKey: paymentKeys.status(sessionId) });
      }
    },
  });
}
