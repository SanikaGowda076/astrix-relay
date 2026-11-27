import { useEffect, useState } from 'react';

function calcSecondsLeft(targetIso?: string | null): number {
  if (!targetIso) return 0;
  const diff = Math.floor((new Date(targetIso).getTime() - Date.now()) / 1000);
  return Math.max(0, diff);
}

export function useCountdown(targetIso?: string | null) {
  const [secondsLeft, setSecondsLeft] = useState<number>(() => calcSecondsLeft(targetIso));

  useEffect(() => {
    if (!targetIso) {
      setSecondsLeft(0);
      return;
    }

    const initial = calcSecondsLeft(targetIso);
    setSecondsLeft(initial);
    if (initial <= 0) return;

    const timer = window.setInterval(() => {
      const next = calcSecondsLeft(targetIso);
      setSecondsLeft((prev) => (prev === next ? prev : next));
      if (next <= 0) {
        window.clearInterval(timer);
      }
    }, 1000);

    return () => window.clearInterval(timer);
  }, [targetIso]);

  return {
    secondsLeft,
    isExpired: Boolean(targetIso) && secondsLeft <= 0,
    isUrgent: secondsLeft > 0 && secondsLeft <= 120,
  };
}
