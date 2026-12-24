/**
 * Everything the home-screen widgets show, computed from app state in one pure function
 * so it can be unit-tested and shared by the app and the background widget handler.
 */
import { dailyBudget, effectiveAmount, isSpending, spentToday, startOfDay, type DailyBudget } from '@/data/selectors';
import type { AppState, BankKey, Language, Santim, Transaction } from '@/data/types';

/** One transaction as the widgets show it. `bank` null = cash. */
export type WidgetTx = { name: string; amount: Santim; credit: boolean; at: number; category: string; bank: BankKey | null; sms: boolean };

export type WidgetSnapshot = {
  language: Language;
  hidden: boolean;
  /** null when there is neither a monthly budget nor a daily goal for today. */
  daily: DailyBudget | null;
  spentToday: Santim;
  /** The last 7 days, oldest first, ending today. `day` is Date#getDay() (0 = Sunday). */
  week: { day: number; spent: Santim }[];
  /** Newest 3 transactions (no transfers between own accounts). */
  recent: WidgetTx[];
  /** Newest transaction that came from a bank SMS. */
  latestSms: WidgetTx | null;
  /** The two largest account balances. */
  accounts: { label: string; bank: BankKey; balance: Santim }[];
  /** Days in a row at or under the daily goal (see goalStreak). */
  streak: number;
  /** Today's spending per category, largest first. */
  categories: { name: string; color: string; amount: Santim }[];
  /** Today's spending per source (account label, or cash), largest first. */
  sources: { label: string; amount: Santim }[];
  /** Number of spending transactions today, and how many of today's transactions came by SMS. */
  txCountToday: number;
  smsToday: number;
  /** Largest single spending today (0 when none). */
  topToday: Santim;
};

const DAY_MS = 24 * 60 * 60 * 1000;

/** Local midnight `offset` days from the day of `now` (Date handles month ends and DST). */
function midnight(now: number, offset: number) {
  const d = new Date(now);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + offset).getTime();
}

/** Spending per day for the 7 days ending today (local calendar days). */
function lastSevenDays(s: AppState, now: number): WidgetSnapshot['week'] {
  const bounds = Array.from({ length: 8 }, (_, i) => midnight(now, i - 6));
  const days = bounds.slice(0, 7).map((start) => ({ day: new Date(start).getDay(), spent: 0 }));
  for (const t of s.transactions) {
    if (!isSpending(t) || t.occurredAt < bounds[0] || t.occurredAt >= bounds[7]) continue;
    const i = bounds.findIndex((b, k) => t.occurredAt >= b && t.occurredAt < bounds[k + 1]);
    days[i].spent += effectiveAmount(t);
  }
  return days;
}

/** Longest streak counted, so an old history never makes this slow. */
export const STREAK_MAX = 99;

/**
 * Days in a row at or under that day's goal, ending today. Today counts while it is not over;
 * when today is already over the streak is 0. Each past day is judged against the goal it had
 * (dailyBudget() at that day's noon). Stops at a day without any goal, and never counts days before
 * the first transaction (nothing was tracked then).
 */
export function goalStreak(s: AppState, now = Date.now()): number {
  const first = s.transactions.reduce((min, t) => Math.min(min, t.occurredAt), Infinity);
  if (!Number.isFinite(first)) return 0;
  const firstDay = startOfDay(first);
  let streak = 0;
  for (let back = 0; back < STREAK_MAX; back++) {
    const dayStart = midnight(now, -back);
    if (dayStart < firstDay) break;
    const d = dailyBudget(s, back === 0 ? now : dayStart + DAY_MS / 2);
    if (!d) break;
    // dailyBudget's own "today" spending also counts later days, so measure the day itself.
    const dayEnd = midnight(now, -back + 1);
    const spent = s.transactions.reduce((sum, t) => (isSpending(t) && t.occurredAt >= dayStart && t.occurredAt < dayEnd ? sum + effectiveAmount(t) : sum), 0);
    if (spent > d.allowance) break;
    streak++;
  }
  return streak;
}

function toWidgetTx(s: AppState, t: Transaction): WidgetTx {
  const cat = s.categories.find((c) => c.id === t.categoryId);
  const acc = t.accountId ? s.accounts.find((a) => a.id === t.accountId) : undefined;
  return {
    name: t.counterparty,
    amount: effectiveAmount(t),
    credit: t.direction === 'credit',
    at: t.occurredAt,
    category: cat ? (s.settings.language === 'am' ? cat.nameAm : cat.nameEn) : '',
    bank: t.accountId ? (acc?.bank ?? 'other') : null,
    sms: t.source === 'sms',
  };
}

/** Sums by key, largest first. */
function grouped<K extends string>(items: { key: K; amount: Santim }[]) {
  const m = new Map<K, Santim>();
  for (const i of items) m.set(i.key, (m.get(i.key) ?? 0) + i.amount);
  return [...m.entries()].sort((a, b) => b[1] - a[1]);
}

export function buildWidgetSnapshot(s: AppState, now = Date.now()): WidgetSnapshot {
  const am = s.settings.language === 'am';
  const today = midnight(now, 0);
  const tomorrow = midnight(now, 1);
  const visible = s.transactions.filter((t) => !t.isInternalTransfer).sort((a, b) => b.occurredAt - a.occurredAt);
  const todays = visible.filter((t) => t.occurredAt >= today && t.occurredAt < tomorrow);
  const spending = todays.filter(isSpending);
  const latest = visible.find((t) => t.source === 'sms');

  const categories = grouped(spending.map((t) => ({ key: t.categoryId, amount: effectiveAmount(t) }))).map(([id, amount]) => {
    const c = s.categories.find((x) => x.id === id);
    return { name: c ? (am ? c.nameAm : c.nameEn) : id, color: c?.color ?? '#9CA3AF', amount };
  });
  const cash = am ? 'ጥሬ' : 'Cash';
  const sources = grouped(spending.map((t) => ({ key: t.accountId ?? '', amount: effectiveAmount(t) }))).map(([id, amount]) => ({
    label: id ? (s.accounts.find((a) => a.id === id)?.label ?? '?') : cash,
    amount,
  }));

  return {
    language: s.settings.language,
    hidden: s.settings.hideWidgetSpending,
    daily: dailyBudget(s, now),
    spentToday: spentToday(s, now),
    week: lastSevenDays(s, now),
    recent: visible.slice(0, 3).map((t) => toWidgetTx(s, t)),
    latestSms: latest ? toWidgetTx(s, latest) : null,
    accounts: [...s.accounts]
      .sort((a, b) => b.balance - a.balance)
      .slice(0, 2)
      .map((a) => ({ label: a.label, bank: a.bank, balance: a.balance })),
    streak: goalStreak(s, now),
    categories,
    sources,
    txCountToday: spending.length,
    smsToday: todays.filter((t) => t.source === 'sms').length,
    topToday: spending.reduce((max, t) => Math.max(max, effectiveAmount(t)), 0),
  };
}
