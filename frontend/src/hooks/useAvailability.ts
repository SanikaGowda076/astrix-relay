import { useCallback, useRef, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { availabilityApi } from '@/api/availability';
import type {
  AlternativesSearchRequest,
  AvailabilitySearchRequest,
  FlexMapAlternative,
  SlotItem,
} from '@/types/api';

export function useSearchAvailabilityMutation(sessionId?: string) {
  return useMutation({
    mutationFn: (payload: AvailabilitySearchRequest) => {
      if (!sessionId) throw new Error('No active booking session');
      return availabilityApi.search(sessionId, payload);
    },
  });
}

export function useSearchAlternativesMutation(sessionId?: string) {
  return useMutation({
    mutationFn: (payload: AlternativesSearchRequest) => {
      if (!sessionId) throw new Error('No active booking session');
      return availabilityApi.alternatives(sessionId, payload);
    },
  });
}

export function useAvailability(sessionId?: string) {
  const [slots, setSlots] = useState<SlotItem[]>([]);
  const [alternatives, setAlternatives] = useState<FlexMapAlternative[]>([]);
  const [error, setError] = useState<string | null>(null);

  const slotsCacheRef = useRef<Map<string, SlotItem[]>>(new Map());
  const altsCacheRef = useRef<Map<string, FlexMapAlternative[]>>(new Map());

  const slotsMutation = useSearchAvailabilityMutation(sessionId);
  const alternativesMutation = useSearchAlternativesMutation(sessionId);

  const slotsMutateRef = useRef(slotsMutation.mutateAsync);
  slotsMutateRef.current = slotsMutation.mutateAsync;
  const altsMutateRef = useRef(alternativesMutation.mutateAsync);
  altsMutateRef.current = alternativesMutation.mutateAsync;

  const searchSlots = useCallback(
    async (payload: AvailabilitySearchRequest) => {
      if (!sessionId) return [];
      const cacheKey = `${sessionId}::${JSON.stringify(payload)}`;
      const cached = slotsCacheRef.current.get(cacheKey);
      if (cached) {
        setError(null);
        setSlots(cached);
        return cached;
      }

      setError(null);
      try {
        const res = await slotsMutateRef.current(payload);
        slotsCacheRef.current.set(cacheKey, res.slots);
        setSlots(res.slots);
        return res.slots;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Failed to fetch availability';
        setError(msg);
        setSlots([]);
        return [];
      }
    },
    [sessionId],
  );

  const searchAlternatives = useCallback(
    async (payload: AlternativesSearchRequest) => {
      if (!sessionId) return [];
      const cacheKey = `${sessionId}::${JSON.stringify(payload)}`;
      const cached = altsCacheRef.current.get(cacheKey);
      if (cached) {
        setError(null);
        setAlternatives(cached);
        return cached;
      }

      setError(null);
      try {
        const res = await altsMutateRef.current(payload);
        altsCacheRef.current.set(cacheKey, res.alternatives);
        setAlternatives(res.alternatives);
        return res.alternatives;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Failed to search FlexMap alternatives';
        setError(msg);
        setAlternatives([]);
        return [];
      }
    },
    [sessionId],
  );

  const clearAvailabilityCache = useCallback(() => {
    slotsCacheRef.current.clear();
    altsCacheRef.current.clear();
  }, []);

  const clearResults = useCallback(() => {
    slotsCacheRef.current.clear();
    altsCacheRef.current.clear();
    setSlots([]);
    setAlternatives([]);
    setError(null);
  }, []);

  return {
    slots,
    alternatives,
    loadingSlots: slotsMutation.isPending,
    loadingAlternatives: alternativesMutation.isPending,
    error,
    searchSlots,
    searchAlternatives,
    clearAvailabilityCache,
    clearResults,
  };
}
