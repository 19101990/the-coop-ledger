import { useState, useSyncExternalStore } from 'react';
import { todayLocal } from '../utils/format';

const CHECK_EVERY_MS = 30_000;

const subscribe = (onChange: () => void) => {
  const timer = window.setInterval(onChange, CHECK_EVERY_MS);
  // Timers stop while the app is in the background, so also check when it comes back.
  document.addEventListener('visibilitychange', onChange);
  return () => {
    window.clearInterval(timer);
    document.removeEventListener('visibilitychange', onChange);
  };
};

/** Today's date (YYYY-MM-DD, local time), updated when the day changes while the app is open. */
export const useToday = (): string => useSyncExternalStore(subscribe, todayLocal);

/**
 * Date of a form that stays open for days. An untouched form moves along to the new day; once something
 * is filled in (`started`) it keeps its date, because that entry was about the day it was started on.
 */
export function useFormDate(started: boolean, initial?: string): [string, (date: string) => void] {
  const today = useToday();
  const [date, setDate] = useState(initial ?? today);
  const [seenToday, setSeenToday] = useState(today);

  if (today !== seenToday) {
    setSeenToday(today);
    if (date === seenToday && !started) setDate(today);
  }

  return [date, setDate];
}
