import { useCallback, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { bookingSessionsApi } from '@/api/bookingSessions';
import type {
  BookingSessionCreateRequest,
  BookingSessionResponse,
  HoldResponse,
  MessageResponse,
} from '@/types/api';

const SESSION_STORAGE_KEY_PREFIX = 'astrix_booking_session_';
const inflightInitBySlug = new Map<string, Promise<BookingSessionResponse | null>>();

export const bookingSessionKeys = {
  detail: (sessionId: string) => ['booking-session', sessionId] as const,
};

export function useBookingSessionQuery(sessionId?: string) {
  return useQuery({
    queryKey: bookingSessionKeys.detail(sessionId || ''),
    queryFn: () => bookingSessionsApi.get(sessionId!),
    enabled: Boolean(sessionId),
    staleTime: 30 * 1000,
    retry: false,
  });
}

export function useCreateBookingSessionMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: BookingSessionCreateRequest) => bookingSessionsApi.create(payload),
    onSuccess: (created) => {
      queryClient.setQueryData(bookingSessionKeys.detail(created.id), created);
    },
  });
}

export function useConsentMutation(sessionId?: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (consentType?: string) => bookingSessionsApi.consent(sessionId!, consentType),
    onSuccess: () => {
      if (sessionId) {
        queryClient.invalidateQueries({ queryKey: bookingSessionKeys.detail(sessionId) });
      }
    },
  });
}

export function useSendMessageMutation(sessionId?: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ message, lang = 'en' }: { message: string; lang?: string }) =>
      bookingSessionsApi.sendMessage(sessionId!, { message, lang }),
    onSuccess: () => {
      if (sessionId) {
        queryClient.invalidateQueries({ queryKey: bookingSessionKeys.detail(sessionId) });
      }
    },
  });
}

export function useCreateHoldMutation(sessionId?: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (slotToken: string) => bookingSessionsApi.createHold(sessionId!, slotToken),
    onSuccess: () => {
      if (sessionId) {
        queryClient.invalidateQueries({ queryKey: bookingSessionKeys.detail(sessionId) });
      }
    },
  });
}

export function useReleaseHoldMutation(sessionId?: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (holdId: string) => bookingSessionsApi.releaseHold(sessionId!, holdId),
    onSuccess: () => {
      if (sessionId) {
        queryClient.invalidateQueries({ queryKey: bookingSessionKeys.detail(sessionId) });
      }
    },
  });
}

export function useBookingSession(clinicSlug?: string) {
  const queryClient = useQueryClient();
  const [sessionId, setSessionId] = useState<string | undefined>(undefined);
  const [activeHold, setActiveHold] = useState<HoldResponse | null>(null);
  const [initLoading, setInitLoading] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const sessionIdRef = useRef<string | undefined>(sessionId);
  sessionIdRef.current = sessionId;
  const activeHoldRef = useRef<HoldResponse | null>(activeHold);
  activeHoldRef.current = activeHold;

  const sessionQuery = useBookingSessionQuery(sessionId);

  const refreshSession = useCallback(
    async (idToRefresh: string): Promise<BookingSessionResponse> => {
      const updated = await queryClient.fetchQuery({
        queryKey: bookingSessionKeys.detail(idToRefresh),
        queryFn: () => bookingSessionsApi.get(idToRefresh),
        staleTime: 0,
      });
      setSessionId(updated.id);
      return updated;
    },
    [queryClient],
  );

  const initSession = useCallback(
    async (slugOverride?: string, forceNew = false) => {
      const targetSlug = slugOverride || clinicSlug;
      if (!targetSlug) return null;

      if (!forceNew) {
        const existingPromise = inflightInitBySlug.get(targetSlug);
        if (existingPromise) {
          setInitLoading(true);
          try {
            const shared = await existingPromise;
            if (shared) {
              setSessionId(shared.id);
            }
            return shared;
          } finally {
            setInitLoading(false);
          }
        }
      }

      const work = (async (): Promise<BookingSessionResponse | null> => {
        const storageKey = `${SESSION_STORAGE_KEY_PREFIX}${targetSlug}`;
        const existingId = !forceNew ? sessionStorage.getItem(storageKey) : null;
        if (existingId) {
          try {
            const existing = await bookingSessionsApi.get(existingId, { silentError: true });
            if (existing.state !== 'CONFIRMED' && existing.state !== 'CANCELLED') {
              queryClient.setQueryData(bookingSessionKeys.detail(existing.id), existing);
              setSessionId(existing.id);
              return existing;
            }
          } catch {
            sessionStorage.removeItem(storageKey);
          }
        }

        const created = await bookingSessionsApi.create({
          clinic_slug: targetSlug,
          channel: 'web_widget',
        });
        sessionStorage.setItem(storageKey, created.id);
        queryClient.setQueryData(bookingSessionKeys.detail(created.id), created);
        setSessionId(created.id);
        setActiveHold(null);
        return created;
      })();

      if (!forceNew) {
        inflightInitBySlug.set(targetSlug, work);
      }

      setInitLoading(true);
      setError(null);
      try {
        return await work;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unable to start booking session';
        setError(msg);
        return null;
      } finally {
        if (!forceNew) {
          inflightInitBySlug.delete(targetSlug);
        }
        setInitLoading(false);
      }
    },
    [clinicSlug, queryClient],
  );

  const giveConsent = useCallback(async () => {
    const id = sessionIdRef.current;
    if (!id) return null;
    setActionLoading(true);
    setError(null);
    try {
      await bookingSessionsApi.consent(id);
      return await refreshSession(id);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to record consent';
      setError(msg);
      throw err;
    } finally {
      setActionLoading(false);
    }
  }, [refreshSession]);

  const sendMessage = useCallback(
    async (message: string, lang = 'en'): Promise<MessageResponse> => {
      const id = sessionIdRef.current;
      if (!id) throw new Error('No active booking session');
      const res = await bookingSessionsApi.sendMessage(id, { message, lang });
      await refreshSession(id);
      return res;
    },
    [refreshSession],
  );

  const acquireHold = useCallback(
    async (slotToken: string) => {
      const id = sessionIdRef.current;
      if (!id) throw new Error('No active booking session');
      setActionLoading(true);
      setError(null);
      try {
        const hold = await bookingSessionsApi.createHold(id, slotToken);
        setActiveHold(hold);
        await refreshSession(id);
        return hold;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Failed to hold slot';
        setError(msg);
        throw err;
      } finally {
        setActionLoading(false);
      }
    },
    [refreshSession],
  );

  const releaseHold = useCallback(
    async (holdId?: string) => {
      const id = sessionIdRef.current;
      const targetHoldId = holdId || activeHoldRef.current?.hold_id;
      if (!id || !targetHoldId) return;
      setActionLoading(true);
      try {
        await bookingSessionsApi.releaseHold(id, targetHoldId);
        setActiveHold(null);
        await refreshSession(id);
      } finally {
        setActionLoading(false);
      }
    },
    [refreshSession],
  );

  return {
    session: sessionQuery.data ?? null,
    activeHold,
    loading: initLoading || actionLoading,
    error,
    setActiveHold,
    initSession,
    refreshSession,
    giveConsent,
    sendMessage,
    acquireHold,
    releaseHold,
  };
}
