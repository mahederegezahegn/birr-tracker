import type { AppState } from './types';

/**
 * Count for the Activity tab badge: SMS-imported transactions plus SMS waiting for review that
 * arrived after the user last opened Activity (`settings.smsSeenAt`).
 */
export function smsBadgeCount(s: Pick<AppState, 'transactions' | 'reviews'>, seenAt: number): number {
  let n = 0;
  for (const t of s.transactions) if (t.source === 'sms' && t.occurredAt > seenAt) n += 1;
  for (const r of s.reviews) if (r.receivedAt > seenAt) n += 1;
  return n;
}

/** Text shown in the badge, or null when there is nothing to show. */
export function badgeLabel(count: number): string | null {
  if (!Number.isFinite(count) || count <= 0) return null;
  return count > 99 ? '99+' : String(Math.floor(count));
}
