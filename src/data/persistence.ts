/**
 * Browser demo persistence: made-up demo data kept in localStorage.
 * The phone uses persistence.native.ts (encrypted SQLite) instead; Metro picks it by platform.
 */
import { createDemoState } from './demo';
import type { AppState } from './types';

const STORAGE_KEY = 'birr-tracker-demo-v2';

export const persistence = {
  kind: 'demo' as 'demo' | 'sqlite',

  initialState(): AppState {
    if (typeof localStorage !== 'undefined') {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) return { ...createDemoState(), ...(JSON.parse(raw) as AppState) };
      } catch {
        // ignore corrupt demo state
      }
    }
    return createDemoState();
  },

  /** Nothing to load asynchronously in the demo. */
  async load(_base: AppState): Promise<AppState | null> {
    return null;
  },

  async save(_prev: AppState, next: AppState): Promise<void> {
    if (typeof localStorage === 'undefined') return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // storage full or disabled: the demo still works in memory
    }
  },

  async wipe(): Promise<AppState> {
    if (typeof localStorage !== 'undefined') localStorage.removeItem(STORAGE_KEY);
    return createDemoState();
  },

  isEncrypted: () => false,

  resetReason: (): string | null => null,
};
