/** Pure check-out rules for a waiter shift (no native imports, so they are unit-testable). */
import type { SyncResult } from './run';

export type CheckoutOutcome =
  | { ok: true; sent: number }
  | { ok: false; reason: 'login-required' | 'inactive' | 'failed' | 'rejected'; result?: SyncResult };

/** A check-out is clean only when nothing failed, nothing was left out and nothing was rejected. */
export function checkoutOutcome(result: SyncResult): CheckoutOutcome {
  if (result.error || result.notSent > 0) return { ok: false, reason: 'failed', result };
  if (result.rejected.length > 0) return { ok: false, reason: 'rejected', result };
  return { ok: true, sent: result.sent + result.duplicates };
}

export function isOnShift(shift: { startedAt: number | null } | undefined): boolean {
  return !!shift && shift.startedAt != null;
}
