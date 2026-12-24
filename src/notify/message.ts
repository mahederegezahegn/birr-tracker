import { formatEtb } from '@/data/money';
import { dailyBudget, isSpending, startOfDay, sum } from '@/data/selectors';
import type { AppState } from '@/data/types';
import { translate, type StringKey } from '@/i18n';

/** Where a tap on a goal notification goes: Budgets, with the "set today's goal" sheet open. */
/** Budgets were removed; the morning notification opens Home. */
export const GOAL_URL = '/';

export type GoalMessage = { title: string; body: string; data: { url: string } };

/** Next time the morning notification should fire: today at `hour`:00 if still ahead, else tomorrow. */
export function nextMorning(now: number, hour: number): number {
  const d = new Date(now);
  d.setHours(hour, 0, 0, 0);
  if (d.getTime() > now) return d.getTime();
  d.setDate(d.getDate() + 1);
  return d.getTime();
}

/**
 * The morning notification for the day that contains `at`: that day's goal (custom or projected
 * from the monthly budget), how yesterday went and the days left, or a reminder to set a goal.
 * With `hideWidgetSpending` on it shows no amounts, because it appears on the lock screen.
 */
export function morningMessage(state: AppState, at: number): GoalMessage {
  const tr = (key: StringKey, vars?: Record<string, string | number>) => translate(state.settings.language, key, vars);
  const data = { url: GOAL_URL };
  const hidden = state.settings.hideWidgetSpending;
  const d = dailyBudget(state, at);
  if (!d) return { title: tr('notifNoGoalTitle'), body: tr('notifNoGoalBody'), data };

  const dayStart = startOfDay(at);
  const prev = new Date(dayStart);
  prev.setDate(prev.getDate() - 1);
  const yesterdayStart = prev.getTime();
  const hasHistory = state.transactions.some((t) => t.occurredAt < dayStart);
  const yesterdaySpent = sum(state.transactions.filter((t) => isSpending(t) && t.occurredAt >= yesterdayStart && t.occurredAt < dayStart));
  const firstOfMonth = new Date(at).getDate() === 1;

  const parts: string[] = [];
  if (!hidden && hasHistory && !firstOfMonth) {
    parts.push(yesterdaySpent > 0 ? tr('notifYesterday', { amount: formatEtb(yesterdaySpent) }) : tr('notifYesterdayNone'));
  }
  if (d.monthLimit > 0) {
    if (firstOfMonth) parts.push(tr('notifNewMonth', { n: d.daysLeft }));
    else parts.push(d.daysLeft === 1 ? tr('notifLastDay') : tr('notifDaysLeft', { n: d.daysLeft }));
  }
  if (d.custom) parts.push(tr('notifCustomGoal'));

  // The monthly budget is used up and no custom goal is set for today.
  if (!d.custom && d.allowance <= 0) {
    return { title: tr('notifBudgetUsedTitle'), body: [...parts, tr('notifBudgetUsedBody')].join(' '), data };
  }

  if (hidden) return { title: tr('notifGoalReadyTitle'), body: [...parts, tr('notifTapToSee')].join(' '), data };
  return {
    title: tr('notifGoalTitle', { amount: formatEtb(d.allowance) }),
    body: [...parts, tr('notifTapAdjust')].join(' '),
    data,
  };
}
