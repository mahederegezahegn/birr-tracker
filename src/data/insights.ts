/**
 * Plain-language insights for the Reports screen. Pure: returns i18n keys plus already formatted
 * values, so the screen only translates. Formatting (names, money, dates) comes from `fmt`.
 */
import { median } from './recurring';
import { currentMonth, effectiveAmount, inMonth, isIncome, isSpending, monthRange, shiftMonth, startOfDay, sum, type MonthKey } from './selectors';
import type { AppState, Santim, Transaction } from './types';

const DAY = 24 * 60 * 60 * 1000;

/** Keys of the insights i18n strings (must exist in `src/i18n/index.ts`). */
export type InsightKey =
  | 'insCategoryUp'
  | 'insCategoryDown'
  | 'insTopWeekday'
  | 'insTopMerchant'
  | 'insAvgUnderGoal'
  | 'insAvgOverGoal'
  | 'insDaysUnderGoal'
  | 'insStreak'
  | 'insSavingsRate'
  | 'insOverspentIncome'
  | 'insUnusual';

export type Insight = {
  id: string;
  key: InsightKey;
  vars: Record<string, string | number>;
  icon: string;
  tone: 'good' | 'warn' | 'neutral';
};

export type InsightFormat = {
  money: (amount: Santim) => string;
  categoryName: (categoryId: string) => string;
  /** Long month name ("November"). */
  monthName: (m: MonthKey) => string;
  /** Plural weekday name ("Saturdays"); 0 = Sunday. */
  weekdayName: (day: number) => string;
  /** Short date ("Dec 3"). */
  date: (t: number) => string;
};

/** Days of `m` that have passed by `now` (whole month for past months, 0 for future ones). */
function elapsedDays(m: MonthKey, now: number) {
  const { start, end } = monthRange(m.year, m.month);
  const days = new Date(m.year, m.month + 1, 0).getDate();
  if (now >= end) return days;
  if (now < start) return 0;
  return new Date(now).getDate();
}

/** Spending per category; for an unfinished month only its first `days` days are counted. */
function byCategory(txs: Transaction[], until?: number) {
  const map = new Map<string, Santim>();
  for (const t of txs) {
    if (!isSpending(t) || t.categoryId === 'internal' || (until != null && t.occurredAt >= until)) continue;
    map.set(t.categoryId, (map.get(t.categoryId) ?? 0) + effectiveAmount(t));
  }
  return map;
}

export function computeInsights(s: AppState, m: MonthKey, fmt: InsightFormat, now = Date.now()): Insight[] {
  const out: Insight[] = [];
  const { start, end } = monthRange(m.year, m.month);
  const elapsed = elapsedDays(m, now);
  if (elapsed === 0) return out;
  const daysInMonth = new Date(m.year, m.month + 1, 0).getDate();
  const partial = elapsed < daysInMonth;
  const monthTxs = inMonth(s.transactions, m);
  const spending = monthTxs.filter(isSpending);
  const spent = sum(spending);

  // 1. Biggest category change vs last month (same number of days when this month is unfinished).
  const prev = shiftMonth(m, -1);
  const prevStart = monthRange(prev.year, prev.month).start;
  const cur = byCategory(monthTxs);
  const before = byCategory(inMonth(s.transactions, prev), partial ? prevStart + elapsed * DAY : undefined);
  const changes = [...new Set([...cur.keys(), ...before.keys()])]
    .map((id) => ({ id, now: cur.get(id) ?? 0, was: before.get(id) ?? 0 }))
    .filter((x) => x.was >= 20_000 && Math.abs(x.now - x.was) >= 10_000)
    .map((x) => ({ ...x, pct: Math.round(((x.now - x.was) / x.was) * 100) }))
    .filter((x) => Math.abs(x.pct) >= 10);
  const up = changes.filter((x) => x.pct > 0).sort((a, b) => b.now - b.was - (a.now - a.was))[0];
  const down = changes.filter((x) => x.pct < 0).sort((a, b) => a.now - a.was - (b.now - b.was))[0];
  if (up) out.push({ id: `cat-up-${up.id}`, key: 'insCategoryUp', icon: 'trending-up', tone: 'warn', vars: { category: fmt.categoryName(up.id), pct: up.pct, month: fmt.monthName(prev) } });
  if (down) out.push({ id: `cat-down-${down.id}`, key: 'insCategoryDown', icon: 'trending-down', tone: 'good', vars: { category: fmt.categoryName(down.id), pct: Math.abs(down.pct), month: fmt.monthName(prev) } });

  // 2. Average daily spend vs the daily goal from the monthly budget.
  const overall = s.budgets.find((b) => b.categoryId === null);
  const avg = Math.round(spent / elapsed);
  if (overall && overall.limit > 0) {
    const goal = Math.floor(overall.limit / daysInMonth / 100) * 100;
    out.push({
      id: 'avg-goal',
      key: avg <= goal ? 'insAvgUnderGoal' : 'insAvgOverGoal',
      icon: 'speedometer',
      tone: avg <= goal ? 'good' : 'warn',
      vars: { avg: fmt.money(avg), goal: fmt.money(goal) },
    });

    // 3. Days under the goal, and the current streak.
    const perDay = new Array<number>(elapsed).fill(0);
    for (const t of spending) {
      const i = new Date(t.occurredAt).getDate() - 1;
      if (i < elapsed) perDay[i] += effectiveAmount(t);
    }
    const under = perDay.filter((v) => v <= goal).length;
    out.push({ id: 'days-under', key: 'insDaysUnderGoal', icon: 'calendar-check-outline', tone: under >= elapsed / 2 ? 'good' : 'neutral', vars: { n: under, total: elapsed } });
    // Streak ends today for the current month (today counts only once it is under so far).
    let streak = 0;
    for (let i = elapsed - 1; i >= 0 && perDay[i] <= goal; i--) streak++;
    if (streak >= 3) out.push({ id: 'streak', key: 'insStreak', icon: 'fire', tone: 'good', vars: { n: streak } });
  }

  // 4. Biggest spending day of the week (last 8 weeks up to the end of this month / now).
  const wEnd = Math.min(end, now);
  const wStart = startOfDay(wEnd) - 55 * DAY;
  const weekday = new Array<number>(7).fill(0);
  let weekCount = 0;
  for (const t of s.transactions) {
    if (!isSpending(t) || t.occurredAt < wStart || t.occurredAt >= wEnd) continue;
    weekday[new Date(t.occurredAt).getDay()] += effectiveAmount(t);
    weekCount++;
  }
  if (weekCount >= 10) {
    const top = weekday.indexOf(Math.max(...weekday));
    out.push({ id: 'weekday', key: 'insTopWeekday', icon: 'calendar-week', tone: 'neutral', vars: { day: fmt.weekdayName(top), avg: fmt.money(Math.round(weekday[top] / 8)) } });
  }

  // 5. Top merchant this month.
  const merchants = new Map<string, { amount: Santim; n: number }>();
  for (const t of spending) {
    if (t.categoryId === 'internal') continue;
    const cur2 = merchants.get(t.counterparty) ?? { amount: 0, n: 0 };
    merchants.set(t.counterparty, { amount: cur2.amount + effectiveAmount(t), n: cur2.n + 1 });
  }
  const topM = [...merchants.entries()].sort((a, b) => b[1].amount - a[1].amount)[0];
  if (topM && spent > 0) {
    out.push({ id: 'merchant', key: 'insTopMerchant', icon: 'storefront-outline', tone: 'neutral', vars: { name: topM[0], amount: fmt.money(topM[1].amount), n: topM[1].n, pct: Math.round((topM[1].amount / spent) * 100) } });
  }

  // 6. Income vs expense.
  const income = sum(monthTxs.filter(isIncome));
  if (income > 0) {
    if (income >= spent) out.push({ id: 'savings-rate', key: 'insSavingsRate', icon: 'piggy-bank-outline', tone: 'good', vars: { pct: Math.round(((income - spent) / income) * 100), amount: fmt.money(income - spent) } });
    else out.push({ id: 'overspent', key: 'insOverspentIncome', icon: 'alert-circle-outline', tone: 'warn', vars: { amount: fmt.money(spent - income) } });
  }

  // 7. Unusually large payment: ≥ ETB 1,000, ≥ 3× the typical payment of the last 90 days, and
  //    (when the payee was paid ≥3 times before) ≥ 2× what that payee usually gets.
  const histTxs = s.transactions.filter((t) => isSpending(t) && t.occurredAt >= start - 90 * DAY && t.occurredAt < end);
  if (histTxs.length >= 10) {
    const typical = median(histTxs.map(effectiveAmount));
    const payeeTypical = (t: Transaction) => {
      const past = histTxs.filter((x) => x.id !== t.id && x.counterparty === t.counterparty).map(effectiveAmount);
      return past.length >= 3 ? median(past) : 0;
    };
    const big = spending
      .filter((t) => t.categoryId !== 'internal' && effectiveAmount(t) >= Math.max(100_000, typical * 3))
      .filter((t) => effectiveAmount(t) >= payeeTypical(t) * 2)
      .sort((a, b) => effectiveAmount(b) - effectiveAmount(a))[0];
    if (big) out.push({ id: `unusual-${big.id}`, key: 'insUnusual', icon: 'alert-decagram-outline', tone: 'warn', vars: { amount: fmt.money(effectiveAmount(big)), name: big.counterparty, date: fmt.date(big.occurredAt), times: Math.round(effectiveAmount(big) / Math.max(1, typical)) } });
  }

  return out;
}

/** True when `m` is the month of `now`. */
export const isCurrentMonth = (m: MonthKey, now = Date.now()) => {
  const c = currentMonth(now);
  return c.year === m.year && c.month === m.month;
};
