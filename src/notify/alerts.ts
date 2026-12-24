import { paydayDay, payPeriod } from '@/data/income';
import { formatEtb } from '@/data/money';
import { budgetStatuses, currentMonth, isSpending, sum, type BudgetStatus } from '@/data/selectors';
import type { AppState } from '@/data/types';
import { translate, type StringKey } from '@/i18n';

import type { GoalMessage } from './message';

/** Where a tap on a budget alert goes. */
/** Budgets were removed; old budget notifications open Home instead. */
export const BUDGETS_URL = '/';

export type AlertThreshold = 80 | 100;

export type BudgetAlert = GoalMessage & {
  /** tipsSeen key, e.g. "alert:2026-12:groceries:80". */
  key: string;
  threshold: AlertThreshold;
};

const ALERT_PREFIX = 'alert:';

/** "2026-12" for the month that contains `now`. */
export function alertMonth(now: number): string {
  const m = currentMonth(now);
  return `${m.year}-${String(m.month + 1).padStart(2, '0')}`;
}

export function alertKey(month: string, categoryId: string | null, threshold: AlertThreshold): string {
  return `${ALERT_PREFIX}${month}:${categoryId ?? 'overall'}:${threshold}`;
}

function nameOf(state: AppState, status: BudgetStatus): string {
  const tr = (key: StringKey) => translate(state.settings.language, key);
  if (!status.category) return tr('alertOverall');
  return state.settings.language === 'am' ? status.category.nameAm : status.category.nameEn;
}

/**
 * Budget statuses as the Home card shows them: category budgets per calendar month; the overall
 * budget per pay period when `goalPeriod` is 'payday' and a payday is known.
 */
function alertStatuses(state: AppState, now: number): BudgetStatus[] {
  const statuses = budgetStatuses(state, currentMonth(now));
  const payday = state.settings.goalPeriod === 'payday' ? paydayDay(state, now) : null;
  if (payday == null) return statuses;
  const { start, end } = payPeriod(payday, now);
  const spent = sum(state.transactions.filter((t) => isSpending(t) && t.occurredAt >= start && t.occurredAt < end));
  return statuses.map((st) => {
    if (st.budget.categoryId !== null) return st;
    const ratio = st.budget.limit > 0 ? spent / st.budget.limit : 0;
    return { ...st, spent, ratio, level: ratio >= 1 ? 'over' : ratio >= 0.8 ? 'near' : 'ok' };
  });
}

/** The alert text for one budget at a threshold. No amounts when `hideWidgetSpending` is on. */
export function alertMessage(state: AppState, status: BudgetStatus, threshold: AlertThreshold): GoalMessage {
  const tr = (key: StringKey, vars?: Record<string, string | number>) => translate(state.settings.language, key, vars);
  const data = { url: BUDGETS_URL };
  const name = nameOf(state, status);
  const pct = Math.floor(status.ratio * 100);
  const limit = status.budget.limit;
  if (state.settings.hideWidgetSpending) {
    return threshold === 100
      ? { title: tr('alertOverTitleHidden', { name }), body: tr('alertTapToSee'), data }
      : { title: tr('alertNearTitleHidden', { name, pct }), body: tr('alertTapToSee'), data };
  }
  if (threshold === 100) {
    return {
      title: tr('alertOverTitle', { name, over: formatEtb(Math.max(0, status.spent - limit)) }),
      body: tr('alertOverBody', { spent: formatEtb(status.spent), limit: formatEtb(limit) }),
      data,
    };
  }
  return {
    title: tr('alertNearTitle', { name, pct, limit: formatEtb(limit) }),
    body: tr('alertNearBody', { left: formatEtb(Math.max(0, limit - status.spent)) }),
    data,
  };
}

/**
 * Which budget alerts should fire now: for each budget (category or overall) of the current month
 * whose spending crossed 80% or 100% and was not alerted yet this month. Only the highest crossed
 * threshold fires; the lower one is marked as sent too, so a budget that jumps straight past 100%
 * gets one "over budget" alert. Returns no alerts when the setting is off.
 */
export function pendingBudgetAlerts(state: AppState, now = Date.now()): BudgetAlert[] {
  if (!state.settings.budgetAlerts) return [];
  const month = alertMonth(now);
  const seen = new Set(state.settings.tipsSeen);
  const out: BudgetAlert[] = [];
  for (const status of alertStatuses(state, now)) {
    if (status.budget.limit <= 0) continue;
    const threshold: AlertThreshold | null = status.ratio >= 1 ? 100 : status.ratio >= 0.8 ? 80 : null;
    if (threshold == null) continue;
    const key = alertKey(month, status.budget.categoryId, threshold);
    if (seen.has(key)) continue;
    out.push({ ...alertMessage(state, status, threshold), key, threshold });
  }
  return out;
}

/**
 * tipsSeen after sending `sent`: adds their keys (and the 80% key under a 100% one) and drops
 * alert keys from earlier months so the list does not grow forever. Other tips are kept.
 */
export function markAlertsSent(tipsSeen: string[], sent: BudgetAlert[], now = Date.now()): string[] {
  const month = alertMonth(now);
  const current = `${ALERT_PREFIX}${month}:`;
  const keep = tipsSeen.filter((k) => !k.startsWith(ALERT_PREFIX) || k.startsWith(current));
  const add = sent.flatMap((a) => (a.threshold === 100 ? [a.key, a.key.replace(/:100$/, ':80')] : [a.key]));
  return [...new Set([...keep, ...add])];
}

/** A sample alert for "Send test": the budget closest to (or furthest over) its limit. */
export function sampleBudgetAlert(state: AppState, now = Date.now()): GoalMessage {
  const statuses = alertStatuses(state, now).filter((s) => s.budget.limit > 0);
  if (statuses.length === 0) {
    const tr = (key: StringKey) => translate(state.settings.language, key);
    return { title: tr('alertTestTitle'), body: tr('alertTestBody'), data: { url: BUDGETS_URL } };
  }
  const top = statuses.reduce((a, b) => (b.ratio > a.ratio ? b : a));
  return alertMessage(state, top, top.ratio >= 1 ? 100 : 80);
}
