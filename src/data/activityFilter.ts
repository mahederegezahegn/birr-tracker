/**
 * Pure filtering, sorting and grouping for the Activity (expense manager) screen.
 * No React here so it can be unit-tested and reused.
 */
import { effectiveAmount, isIncome, isSpending, startOfDay } from './selectors';
import type { Santim, Transaction } from './types';

const DAY = 24 * 60 * 60 * 1000;

export type FlowType = 'all' | 'spending' | 'income' | 'transfers';
export type RangeKey = 'all' | 'week' | 'month' | 'lastMonth';
export type SortKey = 'newest' | 'largest';
/** Account id, `'cash'` for cash entries (accountId null), or null for every source. */
export type SourceKey = string | null;

export type ActivityFilter = {
  query: string;
  categoryId: string | null;
  source: SourceKey;
  flow: FlowType;
  range: RangeKey;
  sort: SortKey;
};

export const DEFAULT_FILTER: ActivityFilter = { query: '', categoryId: null, source: null, flow: 'all', range: 'all', sort: 'newest' };

export const isFilterActive = (f: ActivityFilter) =>
  !!(f.query.trim() || f.categoryId || f.source || f.flow !== 'all' || f.range !== 'all');

/** [start, end) of a date range; end is Infinity for open ranges. Weeks start on Monday. */
export function rangeBounds(range: RangeKey, now: number): { start: number; end: number } {
  const d = new Date(now);
  switch (range) {
    case 'week': {
      const today = startOfDay(now);
      const sinceMonday = (d.getDay() + 6) % 7;
      const monday = new Date(today);
      monday.setDate(monday.getDate() - sinceMonday);
      return { start: monday.getTime(), end: Infinity };
    }
    case 'month':
      return { start: new Date(d.getFullYear(), d.getMonth(), 1).getTime(), end: Infinity };
    case 'lastMonth':
      return { start: new Date(d.getFullYear(), d.getMonth() - 1, 1).getTime(), end: new Date(d.getFullYear(), d.getMonth(), 1).getTime() };
    default:
      return { start: -Infinity, end: Infinity };
  }
}

/** Amount as the user might type it: "250", "250.5", "250.50", "1,250". */
function amountTexts(t: Transaction): string[] {
  const birr = effectiveAmount(t) / 100;
  const raw = t.amount / 100;
  return [String(birr), birr.toFixed(2), String(raw), raw.toFixed(2)];
}

export function matchesQuery(t: Transaction, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  const numeric = q.replace(/,/g, '');
  if (/^\d+(\.\d*)?$/.test(numeric) && amountTexts(t).some((a) => a.startsWith(numeric))) return true;
  return `${t.counterparty} ${t.note ?? ''} ${t.reference ?? ''}`.toLowerCase().includes(q);
}

export function matchesFlow(t: Transaction, flow: FlowType): boolean {
  if (flow === 'spending') return isSpending(t);
  if (flow === 'income') return isIncome(t);
  if (flow === 'transfers') return t.isInternalTransfer;
  return true;
}

export function filterTransactions(txs: Transaction[], f: ActivityFilter, now = Date.now()): Transaction[] {
  const { start, end } = rangeBounds(f.range, now);
  const out = txs.filter((t) => {
    if (t.occurredAt < start || t.occurredAt >= end) return false;
    if (f.source === 'cash' ? t.accountId !== null : f.source && t.accountId !== f.source) return false;
    if (f.categoryId && t.categoryId !== f.categoryId) return false;
    if (!matchesFlow(t, f.flow)) return false;
    return matchesQuery(t, f.query);
  });
  return f.sort === 'largest'
    ? out.sort((a, b) => effectiveAmount(b) - effectiveAmount(a) || b.occurredAt - a.occurredAt)
    : out.sort((a, b) => b.occurredAt - a.occurredAt);
}

export type ActivitySummary = { spent: Santim; income: Santim; count: number };

export function summarize(txs: Transaction[]): ActivitySummary {
  let spent = 0;
  let income = 0;
  for (const t of txs) {
    if (isSpending(t)) spent += effectiveAmount(t);
    else if (isIncome(t)) income += effectiveAmount(t);
  }
  return { spent, income, count: txs.length };
}

export type ActivitySection = {
  key: string;
  /** Start of the local day, or null for the single "largest first" section. */
  day: number | null;
  spent: Santim;
  income: Santim;
  data: Transaction[];
};

/**
 * Groups already-filtered transactions for a SectionList: one section per day when sorted by date,
 * one section for everything when sorted by size (day headers make no sense there).
 */
export function buildSections(txs: Transaction[], sort: SortKey): ActivitySection[] {
  if (!txs.length) return [];
  if (sort === 'largest') {
    const s = summarize(txs);
    return [{ key: 'largest', day: null, spent: s.spent, income: s.income, data: txs }];
  }
  const sections: ActivitySection[] = [];
  for (const t of txs) {
    const day = startOfDay(t.occurredAt);
    let sec = sections[sections.length - 1];
    if (!sec || sec.day !== day) {
      sec = { key: `d${day}`, day, spent: 0, income: 0, data: [] };
      sections.push(sec);
    }
    sec.data.push(t);
    if (isSpending(t)) sec.spent += effectiveAmount(t);
    else if (isIncome(t)) sec.income += effectiveAmount(t);
  }
  return sections;
}

/** SMS transactions that happened today (for the "N new SMS imported today" subtitle). */
export function smsToday(txs: Transaction[], now = Date.now()): number {
  const start = startOfDay(now);
  return txs.reduce((n, t) => (t.source === 'sms' && t.occurredAt >= start && t.occurredAt < start + DAY ? n + 1 : n), 0);
}
