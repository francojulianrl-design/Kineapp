import { useEffect, useState } from 'react';
import { formatIsoDate } from './clinicalMath';

/**
 * Returns the current local calendar date as YYYY-MM-DD and automatically
 * advances right after midnight (00:00) or when the tab regains visibility/focus.
 * Guarantees daily tests and check-ins renew cleanly every new day without reload.
 */
export function useTodayIso(): string {
  const [todayIso, setTodayIso] = useState<string>(() => formatIsoDate(new Date()));

  useEffect(() => {
    let timeoutId: number | undefined;

    const syncAndSchedule = () => {
      const now = new Date();
      const currentIso = formatIsoDate(now);
      setTodayIso((prev) => (prev === currentIso ? prev : currentIso));

      const nextMidnight = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate() + 1,
        0,
        0,
        2,
      );
      const msUntilMidnight = Math.max(1000, nextMidnight.getTime() - now.getTime());
      window.clearTimeout(timeoutId);
      timeoutId = window.setTimeout(syncAndSchedule, msUntilMidnight);
    };

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        syncAndSchedule();
      }
    };

    syncAndSchedule();
    window.addEventListener('focus', syncAndSchedule);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);

    return () => {
      window.clearTimeout(timeoutId);
      window.removeEventListener('focus', syncAndSchedule);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
    };
  }, []);

  return todayIso;
}
