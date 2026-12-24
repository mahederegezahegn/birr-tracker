/**
 * Salary / payday detection and pay-period dates. Pure; imports only `recurring.ts` helpers so
 * `selectors.ts` can use it without an import cycle.
 */
import { clusterByAmount, DAY, dateInMonth, dayStart, median, monthStartBack, normalizeCounterparty, txCost, typicalDay } from './recurring';
import type { AppState, Santim, Transaction } from './types';

export type SalaryInfo = {
  payer: string;
  /** Typical salary amount (median). */
  amount: Santim;
  /** Usual day of month (1-31). */
  day: number;
  lastAt: number;
  /** Distinct months with a salary credit in the window. */
  months: number;
};

/** Credits smaller than this (ETB 1,000) are never taken for a salary unless categorised as one. */
const MIN_SALARY = 100_000;
const MONTHS_BACK = 3;

const isIncomeTx = (t: Transaction) => t.direction === 'credit' && !t.isInternalTransfer && t.categoryId !== 'internal';
const monthsOf = (ts: number[]) => new Set(ts.map((t) => `${new Date(t).getFullYear()}-${new Date(t).getMonth()}`)).size;

/**
 * Detects the salary in the last 4 months:
 * 1. credits categorised 'salary' (one is enough);
 * 2. otherwise large (≥ ETB 1,000) credits from the same payer, amount within ±15%, at most one
 *    per month, in ≥2 months, on a similar day (±5 days). The largest such payer wins.
 */
export function detectSalary(transactions: Transaction[], now = Date.now()): SalaryInfo | null {
  const from = monthStartBack(now, MONTHS_BACK);
  const credits = transactions.filter((t) => isIncomeTx(t) && t.occurredAt >= from && t.occurredAt <= now);

  const tagged = credits.filter((t) => t.categoryId === 'salary');
  if (tagged.length > 0) {
    const last = tagged.reduce((a, t) => (t.occurredAt > a.occurredAt ? t : a));
    return {
      payer: last.counterparty,
      amount: median(tagged.map(txCost)),
      day: typicalDay(tagged.map((t) => t.occurredAt)).day,
      lastAt: last.occurredAt,
      months: monthsOf(tagged.map((t) => t.occurredAt)),
    };
  }

  const groups = new Map<string, Transaction[]>();
  for (const t of credits) {
    if (txCost(t) < MIN_SALARY) continue;
    const key = normalizeCounterparty(t.counterparty);
    if (!key) continue;
    groups.set(key, [...(groups.get(key) ?? []), t]);
  }
  let best: SalaryInfo | null = null;
  for (const list of groups.values()) {
    for (const cluster of clusterByAmount(list, txCost)) {
      if (cluster.length < 2) break;
      const times = cluster.map((t) => t.occurredAt);
      const months = monthsOf(times);
      if (months < 2 || months !== cluster.length) continue;
      const { day, spread } = typicalDay(times);
      if (spread > 5) continue;
      const amount = median(cluster.map(txCost));
      const last = cluster.reduce((a, t) => (t.occurredAt > a.occurredAt ? t : a));
      if (!best || amount > best.amount) best = { payer: last.counterparty, amount, day, lastAt: last.occurredAt, months };
    }
  }
  return best;
}

/** The payday day the app uses: the one the user set, otherwise the detected one, otherwise null. */
export function paydayDay(s: AppState, now = Date.now()): number | null {
  return s.settings.payday ?? detectSalary(s.transactions, now)?.day ?? null;
}

/** Pay period around `now` for a payday day: [start, end) at local midnight. Payday itself starts a new period. */
export function payPeriod(day: number, now = Date.now()): { start: number; end: number } {
  const today = dayStart(now);
  const d = new Date(now);
  const thisMonth = dateInMonth(d.getFullYear(), d.getMonth(), day);
  if (thisMonth <= today) return { start: thisMonth, end: dateInMonth(d.getFullYear(), d.getMonth() + 1, day) };
  return { start: dateInMonth(d.getFullYear(), d.getMonth() - 1, day), end: thisMonth };
}

/** Next payday after today (local midnight), or null when the payday is unknown. */
export function nextPayday(s: AppState, now = Date.now()): number | null {
  const day = paydayDay(s, now);
  return day == null ? null : payPeriod(day, now).end;
}

/** Whole days from today to the next payday (1 = tomorrow), or null when unknown. */
export function daysUntilPayday(s: AppState, now = Date.now()): number | null {
  const next = nextPayday(s, now);
  return next == null ? null : Math.round((next - dayStart(now)) / DAY);
}
