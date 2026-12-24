/**
 * Recurring payment detection (rent, EEU electricity, water, Ethio telecom packages, DSTV,
 * school fees, loan repayments…). Pure functions over the transaction list; no React, and no
 * import from `selectors.ts` (selectors imports `income.ts`, which imports this file).
 */
import { isFallbackName } from '@/import/pipeline';

import type { AppState, Santim, Transaction } from './types';

export const DAY = 24 * 60 * 60 * 1000;

/** Prefix used in `settings.tipsSeen` to remember payments the user marked "not recurring". */
export const DISMISS_PREFIX = 'rec:';

// ---------------------------------------------------------------------------------------------
// Shared helpers (also used by income.ts)

export function dayStart(t: number) {
  const d = new Date(t);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

export const txCost = (t: Transaction): Santim => t.amount + (t.direction === 'debit' ? (t.fee ?? 0) : 0);
const isOutgoing = (t: Transaction) => t.direction === 'debit' && !t.isInternalTransfer && t.categoryId !== 'internal';

const STRIP_WORDS = /\b(plc|p l c|sc|s c|share company|ltd|limited|llc|inc|pay(ment)?|bill|to|for|from|the|via|merchant|pos|ref)\b/g;

/** "EEU Electricity Bill #4821" → "eeu electricity": lower-case, no digits, refs or company suffixes. */
export function normalizeCounterparty(name: string): string {
  return name
    .toLowerCase()
    .replace(/[0-9*#·•]+/g, ' ')
    .replace(/[!-/:-@[-`{-~’‘“”–—]/g, ' ') // ASCII punctuation; Ge'ez letters are kept
    .replace(STRIP_WORDS, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export const median = (xs: number[]) => {
  if (xs.length === 0) return 0;
  const s = [...xs].sort((a, b) => a - b);
  const mid = s.length >> 1;
  return s.length % 2 ? s[mid] : Math.round((s[mid - 1] + s[mid]) / 2);
};

/** Groups items whose amount is within ±`tolerance` of the group's running median. Largest first. */
export function clusterByAmount<T>(items: T[], amount: (x: T) => number, tolerance = 0.15): T[][] {
  const sorted = [...items].sort((a, b) => amount(a) - amount(b));
  const clusters: T[][] = [];
  for (const it of sorted) {
    const last = clusters[clusters.length - 1];
    const center = last ? median(last.map(amount)) : 0;
    if (last && Math.abs(amount(it) - center) <= center * tolerance) last.push(it);
    else clusters.push([it]);
  }
  return clusters.sort((a, b) => b.length - a.length);
}

/**
 * Typical day of month for a set of dates, handling month-end wrap (30, 31, 1, 2 → ~31).
 * `spread` = largest distance (days) of any date from that typical day.
 */
export function typicalDay(times: number[]): { day: number; spread: number } {
  const days = times.map((t) => new Date(t).getDate());
  const angle = (d: number) => ((d - 1) / 31) * 2 * Math.PI;
  const x = days.reduce((a, d) => a + Math.cos(angle(d)), 0);
  const y = days.reduce((a, d) => a + Math.sin(angle(d)), 0);
  let mean = (Math.atan2(y, x) / (2 * Math.PI)) * 31;
  if (mean < 0) mean += 31;
  const day = (Math.round(mean) % 31) + 1;
  const dist = (d: number) => {
    const diff = Math.abs(d - day) % 31;
    return Math.min(diff, 31 - diff);
  };
  return { day, spread: Math.max(0, ...days.map(dist)) };
}

/** That day of the month (clamped to the month length: 31 → 28 in February) at local midnight. */
export function dateInMonth(year: number, month: number, day: number) {
  const len = new Date(year, month + 1, 0).getDate();
  return new Date(year, month, Math.min(day, len)).getTime();
}

const monthIndex = (t: number) => {
  const d = new Date(t);
  return d.getFullYear() * 12 + d.getMonth();
};

/** Start of the month `back` months before the month of `now`. */
export const monthStartBack = (now: number, back: number) => {
  const d = new Date(now);
  return new Date(d.getFullYear(), d.getMonth() - back, 1).getTime();
};

// ---------------------------------------------------------------------------------------------
// Detection

export type Cadence = 'monthly' | 'weekly';
export type BillStatus = 'paid' | 'upcoming' | 'dueSoon' | 'overdue';

export type RecurringPayment = {
  /** Stable id: normalised counterparty + cadence (used for "not recurring" dismissals). */
  key: string;
  /** Display name: the most recent counterparty text. */
  name: string;
  categoryId: string;
  /** Typical amount (median of the matching payments, fees included). */
  amount: Santim;
  cadence: Cadence;
  /** Monthly: typical day of month (1-31). Weekly: weekday (0 = Sunday). */
  day: number;
  occurrences: number;
  lastPaidAt: number;
  /** Next expected date (local midnight). Overdue items keep the missed date. */
  nextDue: number;
  /** A matching payment already happened for the current period. */
  paidThisPeriod: boolean;
  status: BillStatus;
};

/** How many months back (besides the current one) we look at. */
const MONTHS_BACK = 3;
/** A monthly payment may move this many days around its usual day. */
const DAY_TOLERANCE = 5;
/** A payment counts for this month's due date if it is within this many days of it. */
const PAID_WINDOW = 10;
const WEEKS_BACK = 6;

type Hit = { t: Transaction; at: number; cost: Santim };

function statusFor(paid: boolean, due: number, today: number): BillStatus {
  if (paid) return 'paid';
  if (due < today) return 'overdue';
  if (due - today <= 3 * DAY) return 'dueSoon';
  return 'upcoming';
}

/** Cash withdrawals and app-generated names ("CBE transfer") are not bills. */
const notABill = (t: Transaction) => isFallbackName(t.counterparty) || /\batm\b|withdraw|cash ?out/i.test(t.counterparty);

/** Money sent to a person (no merchant): two similar transfers to a friend are not a bill. */
const isPersonTransfer = (t: Transaction) => t.categoryId === 'transfers';

function monthlyCandidate(norm: string, groupSize: number, hits: Hit[], now: number): RecurringPayment | null {
  const perMonth = new Map<number, number>();
  hits.forEach((h) => perMonth.set(monthIndex(h.at), (perMonth.get(monthIndex(h.at)) ?? 0) + 1));
  if ([...perMonth.values()].some((n) => n > 1)) return null; // several a month → everyday spending
  const months = perMonth.size;
  if (months < 2) return null;
  // Frequent merchants (coffee, supermarket) can match by chance: the bill must be a fair share
  // of what goes to that payee, and three months are needed unless the payee is rarely paid.
  const sparse = groupSize <= 2 * (MONTHS_BACK + 1);
  if (hits.length / groupSize < 0.3) return null;
  if (months < 3 && (!sparse || hits.every((h) => isPersonTransfer(h.t)))) return null;
  const { day, spread } = typicalDay(hits.map((h) => h.at));
  if (spread > DAY_TOLERANCE) return null;
  const last = hits.reduce((a, h) => (h.at > a.at ? h : a));
  const today = dayStart(now);
  if (today - dayStart(last.at) > 45 * DAY) return null; // stopped
  const d = new Date(now);
  const dueThisMonth = dateInMonth(d.getFullYear(), d.getMonth(), day);
  const paid = hits.some((h) => Math.abs(dayStart(h.at) - dueThisMonth) <= PAID_WINDOW * DAY);
  const nextDue = paid ? dateInMonth(d.getFullYear(), d.getMonth() + 1, day) : dueThisMonth;
  return {
    key: `${norm}|monthly`,
    name: last.t.counterparty,
    categoryId: last.t.categoryId,
    amount: median(hits.map((h) => h.cost)),
    cadence: 'monthly',
    day,
    occurrences: hits.length,
    lastPaidAt: last.at,
    nextDue,
    paidThisPeriod: paid,
    status: statusFor(paid, nextDue, today),
  };
}

function weeklyCandidate(norm: string, groupSize: number, hits: Hit[], now: number): RecurringPayment | null {
  const today = dayStart(now);
  const recent = hits.filter((h) => h.at >= today - WEEKS_BACK * 7 * DAY).sort((a, b) => a.at - b.at);
  if (recent.length < 4 || recent.length / groupSize < 0.5) return null;
  const gaps = recent.slice(1).map((h, i) => (dayStart(h.at) - dayStart(recent[i].at)) / DAY);
  if (gaps.some((g) => g < 5 || g > 9)) return null;
  const last = recent[recent.length - 1];
  const nextDue = dayStart(last.at) + 7 * DAY;
  if (today - nextDue > 7 * DAY) return null; // missed two weeks → stopped
  const paid = today - dayStart(last.at) < 4 * DAY;
  return {
    key: `${norm}|weekly`,
    name: last.t.counterparty,
    categoryId: last.t.categoryId,
    amount: median(recent.map((h) => h.cost)),
    cadence: 'weekly',
    day: new Date(last.at).getDay(),
    occurrences: recent.length,
    lastPaidAt: last.at,
    nextDue,
    paidThisPeriod: paid,
    status: statusFor(paid, nextDue, today),
  };
}

/**
 * Finds recurring outgoing payments in the last 4 months (this one + 3 before):
 * - same payee (normalised name) and amount within ±15%;
 * - monthly: at most one payment per month, in ≥3 of the 4 months (≥2 when the payee is rarely
 *   paid otherwise, but always ≥3 for transfers to people), on a similar day (±5 days), and the
 *   cluster is ≥30% of payments to that payee;
 * - ATM/cash withdrawals and app-generated payee names are never bills;
 * - weekly: ≥4 payments in the last 6 weeks, 5–9 days apart, ≥50% of payments to that payee.
 * Sorted by next due date. Dismissed keys (without the `rec:` prefix) are left out.
 */
export function detectRecurring(transactions: Transaction[], now = Date.now(), dismissed: Iterable<string> = []): RecurringPayment[] {
  const skip = new Set(dismissed);
  const from = monthStartBack(now, MONTHS_BACK);
  const groups = new Map<string, Hit[]>();
  for (const t of transactions) {
    if (!isOutgoing(t) || notABill(t) || t.occurredAt < from || t.occurredAt > now) continue;
    const norm = normalizeCounterparty(t.counterparty);
    if (!norm) continue;
    const list = groups.get(norm) ?? [];
    list.push({ t, at: t.occurredAt, cost: txCost(t) });
    groups.set(norm, list);
  }
  const out: RecurringPayment[] = [];
  for (const [norm, hits] of groups) {
    if (hits.length < 2) continue;
    for (const cluster of clusterByAmount(hits, (h) => h.cost)) {
      if (cluster.length < 2) break;
      const found = weeklyCandidate(norm, hits.length, cluster, now) ?? monthlyCandidate(norm, hits.length, cluster, now);
      if (found && !skip.has(found.key) && !out.some((x) => x.key === found.key)) out.push(found);
    }
  }
  return out.sort((a, b) => a.nextDue - b.nextDue || b.amount - a.amount);
}

/** Keys the user marked "not recurring" (stored in settings.tipsSeen as `rec:<key>`). */
export const dismissedRecurring = (s: AppState) => s.settings.tipsSeen.filter((x) => x.startsWith(DISMISS_PREFIX)).map((x) => x.slice(DISMISS_PREFIX.length));

export const recurringPayments = (s: AppState, now = Date.now()) => detectRecurring(s.transactions, now, dismissedRecurring(s));

export type BillsSummary = {
  /** Still to pay this calendar month (weekly bills counted for each remaining week). */
  dueThisMonth: Santim;
  /** Already paid this calendar month among the detected bills. */
  paidThisMonth: Santim;
  dueCount: number;
  overdueCount: number;
};

export function billsSummary(bills: RecurringPayment[], now = Date.now()): BillsSummary {
  const d = new Date(now);
  const monthStart = new Date(d.getFullYear(), d.getMonth(), 1).getTime();
  const monthEnd = new Date(d.getFullYear(), d.getMonth() + 1, 1).getTime();
  let due = 0;
  let paid = 0;
  let dueCount = 0;
  let overdueCount = 0;
  for (const b of bills) {
    if (b.status === 'overdue') overdueCount++;
    if (b.paidThisPeriod && b.lastPaidAt >= monthStart) paid += b.amount;
    if (b.cadence === 'monthly') {
      if (!b.paidThisPeriod && b.nextDue < monthEnd) {
        due += b.amount;
        dueCount++;
      }
    } else {
      let n = 0;
      for (let t = b.nextDue; t < monthEnd; t += 7 * DAY) n++;
      due += n * b.amount;
      if (n) dueCount++;
    }
  }
  return { dueThisMonth: due, paidThisMonth: paid, dueCount, overdueCount };
}
