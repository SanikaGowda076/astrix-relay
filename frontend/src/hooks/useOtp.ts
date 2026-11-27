import { useCallback, useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { otpApi } from '@/api/otp';
import { bookingSessionKeys } from './useBookingSession';
import type { OtpSendResponse } from '@/types/api';

export function useOtp(sessionId?: string) {
  const queryClient = useQueryClient();
  const [challenge, setChallenge] = useState<OtpSendResponse | null>(null);
  const [cooldownUntilMs, setCooldownUntilMs] = useState<number | null>(null);
  const [expiresAtMs, setExpiresAtMs] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const requestMutation = useMutation({
    mutationFn: ({ mobile, name }: { mobile: string; name?: string }) => {
      if (!sessionId) throw new Error('No active booking session');
      return otpApi.request(sessionId, { mobile, name }, { silentError: true });
    },
  });

  const verifyMutation = useMutation({
    mutationFn: (code: string) => {
      if (!sessionId) throw new Error('No active booking session');
      return otpApi.verify(sessionId, { code }, { silentError: true });
    },
    onSuccess: () => {
      if (sessionId) {
        queryClient.invalidateQueries({ queryKey: bookingSessionKeys.detail(sessionId) });
      }
    },
  });

  const requestMutateRef = useRef(requestMutation.mutateAsync);
  requestMutateRef.current = requestMutation.mutateAsync;
  const verifyMutateRef = useRef(verifyMutation.mutateAsync);
  verifyMutateRef.current = verifyMutation.mutateAsync;

  const requestOtp = useCallback(async (mobile: string, name?: string) => {
    setError(null);
    const res = await requestMutateRef.current({ mobile, name });
    const now = Date.now();
    setChallenge(res);
    setCooldownUntilMs(now + (res.resend_cooldown_seconds || 60) * 1000);
    setExpiresAtMs(now + (res.expires_in_seconds || 300) * 1000);
    return res;
  }, []);

  const verifyOtp = useCallback(async (code: string) => {
    setError(null);
    return await verifyMutateRef.current(code);
  }, []);

  return {
    challenge,
    cooldownUntilMs,
    expiresAtMs,
    requesting: requestMutation.isPending,
    verifying: verifyMutation.isPending,
    error,
    setError,
    requestOtp,
    verifyOtp,
  };
}
