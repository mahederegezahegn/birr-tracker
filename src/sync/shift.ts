/**
 * Waiter shift: check in, then check out. Check-out sends every unsent transaction first.
 * The shift only ends when everything was accepted, unless the waiter chooses to check out anyway
 * (the unsent items then stay "Not sent" and are sent at the next sync).
 */
import { actions } from '@/data/store';
import type { Transaction } from '@/data/types';

import { checkoutOutcome, type CheckoutOutcome } from './shiftRules';
import { runSync, SyncBlockedError } from './run';

export { isOnShift } from './shiftRules';
export type { CheckoutOutcome } from './shiftRules';

export function checkIn(lastCheckOutAt: number | null, now = Date.now()) {
  actions.updateSettings({ shift: { startedAt: now, lastCheckOutAt } });
}

/**
 * Sends unsent transactions, then ends the shift if the send was clean.
 * With `force`, the shift ends even when the send failed or was partial; the unsent items are kept.
 */
export async function checkOut(txs: Transaction[], { force = false, now = Date.now() } = {}): Promise<CheckoutOutcome> {
  const unsent = txs.filter((t) => t.syncedAt == null);
  let outcome: CheckoutOutcome;
  if (unsent.length === 0) {
    outcome = { ok: true, sent: 0 };
  } else {
    try {
      outcome = checkoutOutcome(await runSync(unsent, now));
    } catch (e) {
      if (e instanceof SyncBlockedError) {
        outcome = { ok: false, reason: e.message === 'inactive' ? 'inactive' : 'login-required' };
      } else {
        throw e;
      }
    }
  }
  if (outcome.ok || force) {
    actions.updateSettings({ shift: { startedAt: null, lastCheckOutAt: now } });
  }
  return outcome;
}
