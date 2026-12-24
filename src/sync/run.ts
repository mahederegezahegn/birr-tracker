/**
 * Sends transactions to the backend in batches and records which ones were accepted.
 * Rejected items stay Not sent and carry their reason. A network failure stops the run and
 * leaves every remaining item Not sent, so the UI can show the count and offer to retry.
 */
import { actions } from '@/data/store';
import type { Transaction } from '@/data/types';

import { ApiError, fetchMe, loadSession, MAX_BATCH_ITEMS, postBatch } from './api';

export type SyncResult = {
  sent: number;
  duplicates: number;
  rejected: { clientId: string; message: string }[];
  /** Items not attempted because the connection failed or the run stopped. */
  notSent: number;
  error: ApiError | null;
};

export class SyncBlockedError extends Error {}

const newBatchId = () => `b-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

/** Runs a send for the given transactions. Throws SyncBlockedError if login or activity blocks it. */
export async function runSync(txs: Transaction[], now = Date.now()): Promise<SyncResult> {
  const session = await loadSession(now);
  if (!session) throw new SyncBlockedError('login-required');

  const me = await fetchMe(session.token).catch((e: unknown) => {
    if (e instanceof ApiError && e.code === 'EMPLOYEE_INACTIVE') throw new SyncBlockedError('inactive');
    throw e;
  });
  if (!me.active) throw new SyncBlockedError('inactive');

  const result: SyncResult = { sent: 0, duplicates: 0, rejected: [], notSent: 0, error: null };
  const todo = txs.filter((t) => t.syncedAt == null);
  for (let i = 0; i < todo.length; i += MAX_BATCH_ITEMS) {
    const batch = todo.slice(i, i + MAX_BATCH_ITEMS);
    try {
      const res = await postBatch(session.token, batch, newBatchId());
      const doneIds = [...res.accepted, ...res.duplicates].map((x) => x.clientId);
      actions.markSynced(doneIds, res.serverTime);
      result.sent += res.accepted.length;
      result.duplicates += res.duplicates.length;
      result.rejected.push(...res.rejected.map((r) => ({ clientId: r.clientId, message: r.message })));
    } catch (e) {
      const err = e instanceof ApiError ? e : new ApiError(0, 'SERVER_ERROR', 'Sync failed.', true);
      result.error = err;
      result.notSent = todo.length - i;
      break;
    }
  }
  return result;
}
