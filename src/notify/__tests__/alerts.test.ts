import { createEmptyState } from '@/data/initial';
import type { AppState, Budget, Settings, Transaction } from '@/data/types';

import { alertKey, BUDGETS_URL, markAlertsSent, pendingBudgetAlerts, sampleBudgetAlert } from '../alerts';

// i18n imports the store for its hook; keep the native encrypted DB out of this pure test.
jest.mock('@/data/store', () => ({ useApp: jest.fn() }));

const ETB = (n: number) => n * 100;
const NOW = new Date(2026, 11, 20, 12, 0).getTime();

function tx(id: string, categoryId: string, amount: number, at = new Date(2026, 11, 10, 12)): Transaction {
  return { id, accountId: null, direction: 'debit', amount: ETB(amount), counterparty: id, categoryId, occurredAt: at.getTime(), isInternalTransfer: false, source: 'manual' };
}

function state(budgets: Budget[], txs: Transaction[], settings: Partial<Settings> = {}): AppState {
  const s = createEmptyState();
  return { ...s, settings: { ...s.settings, ...settings }, budgets, transactions: txs };
}

const cat = (s: AppState) => s.categories.find((c) => c.kind === 'expense')!;

describe('pendingBudgetAlerts', () => {
  it('fires 80% once with amounts left', () => {
    const base = state([], []);
    const c = cat(base);
    const s = { ...base, budgets: [{ id: 'b', categoryId: c.id, limit: ETB(7000) }], transactions: [tx('a', c.id, 5740)] };
    const alerts = pendingBudgetAlerts(s, NOW);
    expect(alerts).toHaveLength(1);
    expect(alerts[0].key).toBe(`alert:2026-12:${c.id}:80`);
    expect(alerts[0].title).toBe(`${c.nameEn} at 82% of ETB 7,000`);
    expect(alerts[0].body).toContain('ETB 1,260 left');
    expect(alerts[0].data.url).toBe(BUDGETS_URL);

    const after = { ...s, settings: { ...s.settings, tipsSeen: markAlertsSent(s.settings.tipsSeen, alerts, NOW) } };
    expect(pendingBudgetAlerts(after, NOW)).toEqual([]);
  });

  it('fires only "over budget" when jumping past 100%, and marks 80% too', () => {
    const s = state([{ id: 'o', categoryId: null, limit: ETB(1000) }], [tx('a', 'other', 1340)]);
    const alerts = pendingBudgetAlerts(s, NOW);
    expect(alerts).toHaveLength(1);
    expect(alerts[0].title).toBe('Over budget: Monthly budget +ETB 340');
    const seen = markAlertsSent([], alerts, NOW);
    expect(seen).toEqual(expect.arrayContaining([alertKey('2026-12', null, 100), alertKey('2026-12', null, 80)]));
  });

  it('fires 100% after an earlier 80%', () => {
    const s = state([{ id: 'o', categoryId: null, limit: ETB(1000) }], [tx('a', 'other', 1100)], { tipsSeen: [alertKey('2026-12', null, 80)] });
    expect(pendingBudgetAlerts(s, NOW).map((a) => a.threshold)).toEqual([100]);
  });

  it('shows no amounts in privacy mode', () => {
    const s = state([{ id: 'o', categoryId: null, limit: ETB(1000) }], [tx('a', 'other', 850)], { hideWidgetSpending: true });
    const [a] = pendingBudgetAlerts(s, NOW);
    expect(a.title).toBe('Monthly budget is at 85% of its budget');
    expect(a.title + a.body).not.toMatch(/ETB/);
  });

  it('respects the toggle, ignores last month and budgets under 80%', () => {
    const b = [{ id: 'o', categoryId: null, limit: ETB(1000) }];
    expect(pendingBudgetAlerts(state(b, [tx('a', 'other', 900)], { budgetAlerts: false }), NOW)).toEqual([]);
    expect(pendingBudgetAlerts(state(b, [tx('a', 'other', 900, new Date(2026, 10, 10))]), NOW)).toEqual([]);
    expect(pendingBudgetAlerts(state(b, [tx('a', 'other', 700)]), NOW)).toEqual([]);
  });
});

describe('markAlertsSent', () => {
  it('drops alert keys from earlier months and keeps other tips', () => {
    const next = markAlertsSent(['activitySwipe', 'alert:2026-11:overall:80', 'alert:2026-12:food:80'], [], NOW);
    expect(next).toEqual(['activitySwipe', 'alert:2026-12:food:80']);
  });
});

describe('sampleBudgetAlert', () => {
  it('falls back to a generic message without budgets', () => {
    expect(sampleBudgetAlert(state([], []), NOW).title).toBe('Budget alerts are on');
  });
});
