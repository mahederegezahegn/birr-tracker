import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { dayKey } from './selectors';

/**
 * Today's day key ("2026-12-22"), re-rendering when the day changes: on return to the app and at
 * local midnight. Screens pass it into memos so "today" values do not stay on yesterday.
 */
export function useToday(): string {
  const [today, setToday] = useState(() => dayKey(Date.now()));
  useEffect(() => {
    const check = () => setToday(dayKey(Date.now()));
    const now = new Date();
    const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 5).getTime();
    const timer = setTimeout(check, midnight - now.getTime());
    const sub = AppState.addEventListener('change', (s) => s === 'active' && check());
    return () => {
      clearTimeout(timer);
      sub.remove();
    };
  }, [today]);
  return today;
}
