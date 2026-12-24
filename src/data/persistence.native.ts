/** Phone persistence: everything lives in the encrypted SQLite DB (src/db). */
import { getDbResetReason, isDbEncrypted } from '@/db/client';
import { loadState, persistDiff, wipeDb } from '@/db/repo';

import { createEmptyState } from './initial';
import type { AppState } from './types';

export const persistence = {
  kind: 'sqlite' as 'demo' | 'sqlite',

  /** Empty until `load` resolves; the root layout waits for it. */
  initialState(): AppState {
    return createEmptyState();
  },

  load(base: AppState): Promise<AppState | null> {
    return loadState(base);
  },

  save(prev: AppState, next: AppState): Promise<void> {
    return persistDiff(prev, next);
  },

  async wipe(): Promise<AppState> {
    await wipeDb();
    return createEmptyState();
  },

  isEncrypted: () => isDbEncrypted(),

  /** Non-null when an unreadable DB was recreated during this launch. */
  resetReason: () => getDbResetReason(),
};
