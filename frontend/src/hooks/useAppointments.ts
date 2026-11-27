import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { appointmentsApi } from '@/api/appointments';

export const appointmentKeys = {
  detail: (publicId: string) => ['appointments', publicId] as const,
  history: (publicId: string) => ['appointments', publicId, 'history'] as const,
  recoveryOffers: (publicId: string) => ['appointments', publicId, 'recovery-offers'] as const,
};

export function useAppointmentQuery(publicId?: string) {
  return useQuery({
    queryKey: appointmentKeys.detail(publicId || ''),
    queryFn: () => appointmentsApi.get(publicId!),
    enabled: Boolean(publicId),
  });
}

export function useAppointmentHistoryQuery(publicId?: string) {
  return useQuery({
    queryKey: appointmentKeys.history(publicId || ''),
    queryFn: () => appointmentsApi.history(publicId!),
    enabled: Boolean(publicId),
  });
}

export function useRecoveryOffersQuery(publicId?: string) {
  return useQuery({
    queryKey: appointmentKeys.recoveryOffers(publicId || ''),
    queryFn: () => appointmentsApi.recoveryOffers(publicId!),
    enabled: Boolean(publicId),
  });
}

export function useRescheduleQuoteMutation(publicId: string) {
  return useMutation({
    mutationFn: (newSlotToken: string) => appointmentsApi.rescheduleQuote(publicId, newSlotToken),
  });
}

export function useRescheduleMutation(publicId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (newSlotToken: string) => appointmentsApi.reschedule(publicId, newSlotToken),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: appointmentKeys.detail(publicId) });
      queryClient.invalidateQueries({ queryKey: appointmentKeys.history(publicId) });
    },
  });
}

export function useCancellationQuoteMutation(publicId: string) {
  return useMutation({
    mutationFn: () => appointmentsApi.cancellationQuote(publicId),
  });
}

export function useCancelAppointmentMutation(publicId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (reason?: string) => appointmentsApi.cancel(publicId, reason),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: appointmentKeys.detail(publicId) });
      queryClient.invalidateQueries({ queryKey: appointmentKeys.history(publicId) });
    },
  });
}

export function useAcceptRecoveryOfferMutation(publicId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (offerId: string) => appointmentsApi.acceptRecoveryOffer(publicId, offerId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: appointmentKeys.detail(publicId) });
      queryClient.invalidateQueries({ queryKey: appointmentKeys.recoveryOffers(publicId) });
      queryClient.invalidateQueries({ queryKey: appointmentKeys.history(publicId) });
    },
  });
}

export function useAppointmentHandoffMutation(publicId: string) {
  return useMutation({
    mutationFn: (reason?: string) => appointmentsApi.handoff(publicId, reason),
  });
}
