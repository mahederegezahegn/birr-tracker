import { paydayDay, payPeriod } from './income';
import type { AppState, Budget, Category, Santim, Transaction } from './types';

const DAY = 24 * 60 * 60 * 1000;

export function startOfDay(t: number) {
  const d = new Date(t);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

export function monthRange(year: number, month: number) {
  return { start: new Date(year, month, 1).getTime(), end: new Date(year, month + 1, 1).getTime() };
}

export type MonthKey = { year: number; month: number };

export const currentMonth = (now = Date.now()): MonthKey => {
  const d = new Date(now);
  return { year: d.getFullYear(), month: d.getMonth() };
};

export const shiftMonth = (m: MonthKey, by: number): MonthKey => {
  const d = new Date(m.year, m.month + by, 1);
  return { year: d.getFullYear(), month: d.getMonth() };
};

/** Real spending: debits that are not transfers between the user's own accounts. */
export const isSpending = (t: Transaction) => t.direction === 'debit' && !t.isInternalTransfer;
export const isIncome = (t: Transaction) => t.direction === 'credit' && !t.isInternalTransfer;

export function inMonth(txs: Transaction[], m: MonthKey) {
  const { start, end } = monthRange(m.year, m.month);
  return txs.filter((t) => t.occurredAt >= start && t.occurredAt < end);
}

/** What a transaction really cost or brought in: debits include the bank fee. */
export const effectiveAmount = (t: Transaction): Santim => t.amount + (t.direction === 'debit' ? (t.fee ?? 0) : 0);

export function sum(txs: Transaction[]): Santim {
  return txs.reduce((acc, t) => acc + effectiveAmount(t), 0);
}

export function monthSummary(s: AppState, m: MonthKey) {
  const txs = inMonth(s.transactions, m);
  return { spent: sum(txs.filter(isSpending)), income: sum(txs.filter(isIncome)), count: txs.length };
}

export function spentToday(s: AppState, now = Date.now()) {
  const start = startOfDay(now);
  return sum(s.transactions.filter((t) => t.occurredAt >= start && isSpending(t)));
}

/** Local calendar day as "YYYY-MM-DD" (used to match a one-day custom goal). */
export function dayKey(t: number) {
  const d = new Date(t);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export type DailyBudget = {
  /** Today's goal: the custom goal when the user set one for today, otherwise the automatic one. */
  allowance: Santim;
  /** The automatic goal from the monthly budget (0 when no monthly budget is set). */
  autoAllowance: Santim;
  /** True when `allowance` is a goal the user typed for today. */
  custom: boolean;
  spentToday: Santim;
  /** allowance - spentToday; negative when today is over. */
  remaining: Santim;
  ratio: number;
  level: 'ok' | 'near' | 'over';
  /** Days left in the budget period (month, or until the next payday), today included. */
  daysLeft: number;
  /** 0 when only a custom daily goal is set (no monthly budget). */
  monthLimit: Santim;
  /** Spending this calendar month (also in payday mode). */
  monthSpent: Santim;
  /** What the automatic goal spreads over: the calendar month, or the pay period until payday. */
  period: 'month' | 'payday';
  /** Budget period [periodStart, periodEnd) at local midnight. */
  periodStart: number;
  periodEnd: number;
  /** Spending in the budget period (equals monthSpent in month mode). */
  periodSpent: Santim;
};

/**
 * Today's goal. Automatic goal = what is left of the overall monthly budget (not counting
 * today's spending) split evenly over the remaining days, today included, rounded DOWN to whole
 * birr: overspending one day lowers the next days' goal, underspending raises it.
 * With `settings.goalPeriod === 'payday'` and a known payday (set or detected), the monthly
 * budget applies to the pay period instead (from the last payday to the day before the next).
 * A custom goal set for today replaces the automatic one (kept as typed).
 * Returns null when there is neither a monthly budget nor a custom goal for today.
 * Pass a future `now` (e.g. tomorrow 8:00) to project tomorrow's automatic goal.
 */
export function dailyBudget(s: AppState, now = Date.now()): DailyBudget | null {
  const overall = s.budgets.find((b) => b.categoryId === null);
  const goal = s.settings.dailyGoal;
  const customToday = goal && goal.day === dayKey(now) ? goal.amount : null;
  if (!overall && customToday == null) return null;
  const limit = overall?.limit ?? 0;
  const m = currentMonth(now);
  const month = monthRange(m.year, m.month);
  const today = startOfDay(now);
  const payday = s.settings.goalPeriod === 'payday' ? paydayDay(s, now) : null;
  const range = payday != null ? payPeriod(payday, now) : month;
  const within = (t: Transaction, r: { start: number; end: number }) => t.occurredAt >= r.start && t.occurredAt < r.end;
  const spending = s.transactions.filter((t) => isSpending(t) && (within(t, range) || within(t, month)));
  const periodTxs = spending.filter((t) => within(t, range));
  const beforeToday = sum(periodTxs.filter((t) => t.occurredAt < today));
  const todaySpent = sum(periodTxs.filter((t) => t.occurredAt >= today));
  const daysLeft = Math.max(1, Math.round((range.end - today) / DAY));
  const autoAllowance = overall ? Math.max(0, Math.floor((limit - beforeToday) / daysLeft / 100) * 100) : 0;
  const allowance = customToday ?? autoAllowance;
  const ratio = allowance > 0 ? todaySpent / allowance : todaySpent > 0 ? 1 : 0;
  const remaining = allowance - todaySpent;
  return {
    allowance,
    autoAllowance,
    custom: customToday != null,
    spentToday: todaySpent,
    remaining,
    ratio,
    level: remaining < 0 ? 'over' : ratio >= 0.8 ? 'near' : 'ok',
    daysLeft,
    monthLimit: limit,
    monthSpent: sum(spending.filter((t) => within(t, month))),
    period: payday != null ? 'payday' : 'month',
    periodStart: range.start,
    periodEnd: range.end,
    periodSpent: sum(periodTxs),
  };
}

export type BudgetPart = { categoryId: string; limit: Santim };
export type BudgetSplitSource = 'scaled' | 'history' | 'default';

/** Fallback weights when there are no category limits and no spending history yet. */
const DEFAULT_SPLIT_WEIGHTS: [string, number][] = [
  ['groceries', 30],
  ['dining', 15],
  ['transport', 15],
  ['utilities', 15],
  ['health', 10],
  ['other', 15],
];

/** How many categories keep their own limit when splitting by history; the rest go to 'other'. */
const SPLIT_TOP_N = 6;

/**
 * Splits `total` over `weights` in whole birr (multiples of 100 santim). Each part is floored, and
 * the remainder goes to the largest part so the parts add up to exactly `total`. Parts that round
 * to zero are dropped (their share also goes to the largest), so no limit is zero or negative.
 */
function splitByWeights(total: Santim, weights: [string, number][]): BudgetPart[] {
  const positive = weights.filter(([, w]) => w > 0);
  const weightSum = positive.reduce((acc, [, w]) => acc + w, 0);
  if (total <= 0 || weightSum <= 0) return [];
  const parts = positive
    .map(([categoryId, w]) => ({ categoryId, limit: Math.floor(((total / 100) * w) / weightSum + 1e-9) * 100, w }))
    .sort((a, b) => b.w - a.w || b.limit - a.limit);
  const assigned = parts.reduce((acc, p) => acc + p.limit, 0);
  parts[0].limit += total - assigned;
  return parts
    .filter((p) => p.limit > 0)
    .map(({ categoryId, limit }) => ({ categoryId, limit }))
    .sort((a, b) => b.limit - a.limit);
}

/**
 * Suggests per-category monthly limits that add up to `totalLimit`:
 * 1. category limits already set → scaled proportionally to the new total;
 * 2. otherwise → weighted by real spending per expense category over the last 3 full months plus
 *    this month (top 6 categories keep their own limit, the rest is merged into 'other');
 * 3. no history → default weights over everyday categories.
 * Limits are whole birr; the rounding remainder goes to the largest so the sum is exact.
 */
export function suggestBudgetSplit(s: AppState, totalLimit: Santim, now = Date.now()): BudgetPart[] {
  return suggestBudgetSplitWithSource(s, totalLimit, now).parts;
}

/** Same as `suggestBudgetSplit`, plus which rule produced the split (for UI feedback). */
export function suggestBudgetSplitWithSource(s: AppState, totalLimit: Santim, now = Date.now()): { parts: BudgetPart[]; source: BudgetSplitSource } {
  // 1. Scale what the user already set.
  const existing = s.budgets.filter((b) => b.categoryId !== null && b.limit > 0);
  if (existing.length > 0) {
    return { parts: splitByWeights(totalLimit, existing.map((b) => [b.categoryId as string, b.limit])), source: 'scaled' };
  }

  // 2. Weight by recent spending.
  const cur = currentMonth(now);
  const from = monthRange(shiftMonth(cur, -3).year, shiftMonth(cur, -3).month).start;
  const to = monthRange(cur.year, cur.month).end;
  const byId = new Map(s.categories.map((c) => [c.id, c]));
  const totals = new Map<string, Santim>();
  for (const t of s.transactions) {
    if (!isSpending(t) || t.occurredAt < from || t.occurredAt >= to) continue;
    const cat = byId.get(t.categoryId);
    if (t.categoryId === 'internal' || cat?.kind === 'income') continue;
    const id = cat ? t.categoryId : 'other';
    totals.set(id, (totals.get(id) ?? 0) + effectiveAmount(t));
  }
  const ranked = [...totals.entries()].filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
  if (ranked.length > 0) {
    const top = ranked.slice(0, SPLIT_TOP_N);
    const rest = ranked.slice(SPLIT_TOP_N).reduce((acc, [, v]) => acc + v, 0);
    if (rest > 0) {
      const other = top.find(([id]) => id === 'other');
      if (other) other[1] += rest;
      else top.push(['other', rest]);
    }
    return { parts: splitByWeights(totalLimit, top), source: 'history' };
  }

  // 3. No history: sensible defaults (only categories that exist, if any do).
  const known = DEFAULT_SPLIT_WEIGHTS.filter(([id]) => byId.has(id));
  return { parts: splitByWeights(totalLimit, known.length > 0 ? known : DEFAULT_SPLIT_WEIGHTS), source: 'default' };
}

export type BudgetStatus = {
  budget: Budget;
  category: Category | null;
  spent: Santim;
  ratio: number;
  level: 'ok' | 'near' | 'over';
};

export function budgetStatuses(s: AppState, m: MonthKey): BudgetStatus[] {
  const spending = inMonth(s.transactions, m).filter(isSpending);
  return s.budgets.map((budget) => {
    const category = budget.categoryId ? (s.categories.find((c) => c.id === budget.categoryId) ?? null) : null;
    const spent = sum(budget.categoryId ? spending.filter((t) => t.categoryId === budget.categoryId) : spending);
    const ratio = budget.limit > 0 ? spent / budget.limit : 0;
    return { budget, category, spent, ratio, level: ratio >= 1 ? 'over' : ratio >= 0.8 ? 'near' : 'ok' };
  });
}

export function spendingByCategory(s: AppState, m: MonthKey) {
  const spending = inMonth(s.transactions, m).filter(isSpending);
  const total = sum(spending);
  const map = new Map<string, Santim>();
  spending.forEach((t) => map.set(t.categoryId, (map.get(t.categoryId) ?? 0) + effectiveAmount(t)));
  return [...map.entries()]
    .map(([categoryId, amount]) => ({
      category: s.categories.find((c) => c.id === categoryId),
      amount,
      share: total > 0 ? amount / total : 0,
    }))
    .sort((a, b) => b.amount - a.amount);
}

export function monthlyTrend(s: AppState, endMonth: MonthKey, months = 6) {
  return Array.from({ length: months }, (_, i) => {
    const m = shiftMonth(endMonth, i - months + 1);
    return { month: m, spent: sum(inMonth(s.transactions, m).filter(isSpending)) };
  });
}

export function topMerchants(s: AppState, m: MonthKey, limit = 5) {
  const map = new Map<string, Santim>();
  inMonth(s.transactions, m)
    .filter(isSpending)
    .forEach((t) => map.set(t.counterparty, (map.get(t.counterparty) ?? 0) + effectiveAmount(t)));
  return [...map.entries()]
    .map(([name, amount]) => ({ name, amount }))
    .sort((a, b) => b.amount - a.amount)
    .slice(0, limit);
}

export type DayGroup = { day: number; total: Santim; items: Transaction[] };

/** Groups (already sorted, newest first) transactions by day with the day's spending total. */
export function groupByDay(txs: Transaction[]): DayGroup[] {
  const groups: DayGroup[] = [];
  for (const t of txs) {
    const day = startOfDay(t.occurredAt);
    let g = groups[groups.length - 1];
    if (!g || g.day !== day) {
      g = { day, total: 0, items: [] };
      groups.push(g);
    }
    g.items.push(t);
    if (isSpending(t)) g.total += effectiveAmount(t);
  }
  return groups;
}

export function relativeDayLabel(day: number, now = Date.now(), language: 'en' | 'am' = 'en') {
  const diff = Math.round((startOfDay(now) - day) / DAY);
  const date = new Date(day);
  const dateText = date.toLocaleDateString(language === 'am' ? 'am-ET' : 'en-US', { month: 'short', day: 'numeric' });
  if (diff === 0) return { label: language === 'am' ? 'ዛሬ' : 'Today', date: dateText };
  if (diff === 1) return { label: language === 'am' ? 'ትናንት' : 'Yesterday', date: dateText };
  return { label: date.toLocaleDateString(language === 'am' ? 'am-ET' : 'en-US', { weekday: 'short' }), date: dateText };
}
