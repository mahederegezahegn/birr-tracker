/**
 * App lock state (memory only, never persisted). Locks on cold start and after
 * `lockTimeoutSec` in the background. Phase 5 adds expo-local-authentication on the phone
 * and checks scrypt(PIN) from SecureStore instead of the demo PIN.
 */
import { useEffect, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

import { getState } from '@/data/store';

const MAX_ATTEMPTS = 5;
const COOLDOWN_MS = 30_000;

type LockState = { locked: boolean; failed: number; cooldownUntil: number };

let lock: LockState = { locked: true, failed: 0, cooldownUntil: 0 };
const listeners = new Set<() => void>();
const set = (patch: Partial<LockState>) => {
  lock = { ...lock, ...patch };
  listeners.forEach((l) => l());
};

export const useLock = () =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => lock,
    () => lock
  );

export const lockNow = () => set({ locked: true });
export const unlock = () => set({ locked: false, failed: 0, cooldownUntil: 0 });

/** Returns 'ok', 'wrong' (attempts left) or 'cooldown'. */
export function tryPin(pin: string): { result: 'ok' } | { result: 'wrong'; left: number } | { result: 'cooldown' } {
  if (Date.now() < lock.cooldownUntil) return { result: 'cooldown' };
  if (pin === getState().demoPin) {
    unlock();
    return { result: 'ok' };
  }
  const failed = lock.failed + 1;
  if (failed >= MAX_ATTEMPTS) {
    set({ failed: 0, cooldownUntil: Date.now() + COOLDOWN_MS });
    return { result: 'cooldown' };
  }
  set({ failed });
  return { result: 'wrong', left: MAX_ATTEMPTS - failed };
}

/** Locks the app after it has been in the background longer than the timeout. */
export function useAutoLock() {
  useEffect(() => {
    let backgroundAt: number | null = null;
    const sub = AppState.addEventListener('change', (next) => {
      if (next === 'background' || next === 'inactive') {
        backgroundAt ??= Date.now();
      } else if (next === 'active' && backgroundAt != null) {
        const elapsed = (Date.now() - backgroundAt) / 1000;
        backgroundAt = null;
        const { settings, demoPin } = getState();
        if (settings.onboarded && demoPin && elapsed >= settings.lockTimeoutSec) lockNow();
      }
    });
    return () => sub.remove();
  }, []);
}
