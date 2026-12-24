import { formatEtb } from '@/data/money';
import { dailyBudget, effectiveAmount, isSpending, startOfDay } from '@/data/selectors';
import type { AppState, Santim, Transaction } from '@/data/types';
import { translate, type StringKey } from '@/i18n';

import { nextMorning, type GoalMessage } from './message';

export const EVENING_URL = '/activity';
export const WEEKLY_URL = '/reports';

/** Today at `hour`:00 if still ahead of `now`, else the same hour tomorrow. */
export const nextAtHour = nextMorning;

/** The next Sunday at `hour`:00 that is still ahead of `now` (today if it is Sunday and earlier). */
export function nextSunday(now: number, hour: number): number {
  const d = new Date(now);
  d.setHours(hour, 0, 0, 0);
  d.setDate(d.getDate() + ((7 - d.getDay()) % 7));
  if (d.getTime() <= now) d.setDate(d.getDate() + 7);
  return d.getTime();
}

/** Start of the day `days` calendar days after the day of `t` (negative = before). */
function dayStart(t: number, days: number): number {
  const d = new Date(startOfDay(t));
  d.setDate(d.getDate() + days);
  return d.getTime();
}

function spendingBetween(txs: Transaction[], from: number, to: number): Transaction[] {
  return txs.filter((t) => isSpending(t) && t.occurredAt >= from && t.occurredAt < to);
}

const total = (txs: Transaction[]): Santim => txs.reduce((a, t) => a + effectiveAmount(t), 0);

function topCategory(state: AppState, txs: Transaction[]): { name: string; amount: Santim } | null {
  const map = new Map<string, Santim>();
  for (const t of txs) map.set(t.categoryId, (map.get(t.categoryId) ?? 0) + effectiveAmount(t));
  let best: [string, Santim] | null = null;
  for (const e of map) if (!best || e[1] > best[1]) best = e;
  if (!best) return null;
  const [id, amount] = best;
  const c = state.categories.find((x) => x.id === id);
  const name = c ? (state.settings.language === 'am' ? c.nameAm : c.nameEn) : id;
  return { name, amount };
}

/**
 * Evening summary for the day that contains `at`: what was spent against the day's goal and the
 * top category, or a cheer when nothing was spent. No amounts when `hideWidgetSpending` is on.
 */
export function eveningMessage(state: AppState, at: number): GoalMessage {
  const tr = (key: StringKey, vars?: Record<string, string | number>) => translate(state.settings.language, key, vars);
  const data = { url: EVENING_URL };
  if (state.settings.hideWidgetSpending) return { title: tr('eveningReadyTitle'), body: tr('eveningTapToSee'), data };

  const from = startOfDay(at);
  const txs = spendingBetween(state.transactions, from, dayStart(at, 1));
  const spent = total(txs);
  if (spent <= 0) return { title: tr('eveningNoneTitle'), body: tr('eveningNoneBody'), data };

  const goal = dailyBudget(state, at);
  const parts: string[] = [];
  const top = topCategory(state, txs);
  if (top) parts.push(tr('eveningTop', { name: top.name, amount: formatEtb(top.amount) }));
  if (goal && goal.allowance > 0) {
    const diff = goal.allowance - spent;
    parts.push(diff >= 0 ? tr('eveningUnder', { amount: formatEtb(diff) }) : tr('eveningOver', { amount: formatEtb(-diff) }));
    return { title: tr('eveningTitleGoal', { spent: formatEtb(spent), goal: formatEtb(goal.allowance) }), body: parts.join(' '), data };
  }
  return { title: tr('eveningTitle', { spent: formatEtb(spent) }), body: parts.join(' '), data };
}

export type WeekStats = {
  spent: Santim;
  lastWeek: Santim;
  /** Change vs last week in whole percent; null when last week had no spending. */
  changePct: number | null;
  top: { name: string; amount: Santim } | null;
  /** Days of the week (with a goal) whose spending stayed within that day's goal. */
  daysUnder: number;
  daysWithGoal: number;
};

/** The 7 days ending with the day of `at` (Mon–Sun when `at` is a Sunday) vs the 7 before. */
export function weekStats(state: AppState, at: number): WeekStats {
  const end = dayStart(at, 1);
  const start = dayStart(at, -6);
  const prevStart = dayStart(at, -13);
  const txs = spendingBetween(state.transactions, start, end);
  const spent = total(txs);
  const lastWeek = total(spendingBetween(state.transactions, prevStart, start));
  let daysUnder = 0;
  let daysWithGoal = 0;
  for (let i = 0; i < 7; i++) {
    const from = dayStart(start, i);
    const goal = dailyBudget(state, from + 12 * 60 * 60 * 1000);
    if (!goal || goal.allowance <= 0) continue;
    daysWithGoal++;
    if (total(spendingBetween(state.transactions, from, dayStart(from, 1))) <= goal.allowance) daysUnder++;
  }
  return {
    spent,
    lastWeek,
    changePct: lastWeek > 0 ? Math.round(((spent - lastWeek) / lastWeek) * 100) : null,
    top: topCategory(state, txs),
    daysUnder,
    daysWithGoal,
  };
}

/** Weekly report for the week ending on the day of `at`. No amounts when `hideWidgetSpending` is on. */
export function weeklyMessage(state: AppState, at: number): GoalMessage {
  const tr = (key: StringKey, vars?: Record<string, string | number>) => translate(state.settings.language, key, vars);
  const data = { url: WEEKLY_URL };
  if (state.settings.hideWidgetSpending) return { title: tr('weeklyReadyTitle'), body: tr('weeklyTapToSee'), data };
  const w = weekStats(state, at);
  if (w.spent <= 0 && w.lastWeek <= 0) return { title: tr('weeklyNoneTitle'), body: tr('weeklyTapToSee'), data };
  const parts: string[] = [];
  if (w.changePct != null) {
    if (w.changePct > 0) parts.push(tr('weeklyMore', { pct: w.changePct }));
    else if (w.changePct < 0) parts.push(tr('weeklyLess', { pct: -w.changePct }));
    else parts.push(tr('weeklySame'));
  }
  if (w.top) parts.push(tr('weeklyTop', { name: w.top.name }));
  if (w.daysWithGoal > 0) parts.push(tr('weeklyDaysUnder', { n: w.daysUnder, total: w.daysWithGoal }));
  return { title: tr('weeklyTitle', { spent: formatEtb(w.spent) }), body: parts.length ? parts.join(' ') : tr('weeklyTapToSee'), data };
}
