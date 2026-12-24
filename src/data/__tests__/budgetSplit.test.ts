import { createEmptyState } from '../initial';
import { suggestBudgetSplit, suggestBudgetSplitWithSource } from '../selectors';
import type { AppState, Budget, Transaction } from '../types';

// The store writes through `persistence`; replace it with an in-memory stub so it can run in jest.
jest.mock('../persistence', () => {
  const { createEmptyState: empty } = jest.requireActual('../initial');
  return {
    persistence: {
      kind: 'demo',
      initialState: () => empty(),
      load: async () => null,
      save: async () => undefined,
      wipe: async () => empty(),
      isEncrypted: () => false,
      resetReason: () => null,
    },
  };
});

const ETB = (n: number) => n * 100;

let n = 0;
function tx(categoryId: string, at: Date, amount: number, extra: Partial<Transaction> = {}): Transaction {
  n += 1;
  return { id: `t${n}`, accountId: null, direction: 'debit', amount: ETB(amount), counterparty: 'x', categoryId, occurredAt: at.getTime(), isInternalTransfer: false, source: 'manual', ...extra };
}

function state(budgets: Budget[], txs: Transaction[] = []): AppState {
  return { ...createEmptyState(), budgets, transactions: txs };
}

const cat = (categoryId: string, limit: number): Budget => ({ id: `b-${categoryId}`, categoryId, limit: ETB(limit) });

// 22 Dec 2026 → history window is 1 Sep 2026 .. 31 Dec 2026.
const NOW = new Date(2026, 11, 22, 10).getTime();
const total = (parts: { limit: number }[]) => parts.reduce((a, p) => a + p.limit, 0);
const asMap = (parts: { categoryId: string; limit: number }[]) => Object.fromEntries(parts.map((p) => [p.categoryId, p.limit]));

describe('suggestBudgetSplit', () => {
  it('scales existing category limits to the new total', () => {
    const s = state([{ id: 'o', categoryId: null, limit: ETB(2000) }, cat('groceries', 1000), cat('dining', 500), cat('transport', 500)]);
    const r = suggestBudgetSplitWithSource(s, ETB(3000), NOW);
    expect(r.source).toBe('scaled');
    expect(asMap(r.parts)).toEqual({ groceries: ETB(1500), dining: ETB(750), transport: ETB(750) });
  });

  it('puts the rounding remainder on the largest part so the sum is exact', () => {
    const s = state([cat('groceries', 200), cat('dining', 100), cat('transport', 100)]);
    const parts = suggestBudgetSplit(s, ETB(1000), NOW);
    expect(total(parts)).toBe(ETB(1000));
    expect(asMap(parts)).toEqual({ groceries: ETB(500), dining: ETB(250), transport: ETB(250) });

    const thirds = suggestBudgetSplit(state([cat('groceries', 1), cat('dining', 1), cat('transport', 1)]), ETB(1000), NOW);
    expect(thirds.map((p) => p.limit)).toEqual([ETB(334), ETB(333), ETB(333)]);
  });

  it('weights by spending over the last 3 full months plus this month, ignoring income, internal and older data', () => {
    const s = state(
      [{ id: 'o', categoryId: null, limit: ETB(500) }],
      [
        tx('groceries', new Date(2026, 11, 5), 400),
        tx('groceries', new Date(2026, 8, 2), 200), // September: inside the window
        tx('dining', new Date(2026, 10, 10), 300),
        tx('transport', new Date(2026, 9, 1), 100),
        tx('health', new Date(2026, 7, 20), 5000), // August: too old
        tx('salary', new Date(2026, 11, 1), 9000, { direction: 'credit' }),
        tx('internal', new Date(2026, 11, 3), 7000, { isInternalTransfer: true }),
        tx('salary', new Date(2026, 11, 3), 800), // a debit filed under an income category
      ]
    );
    const r = suggestBudgetSplitWithSource(s, ETB(2000), NOW);
    expect(r.source).toBe('history');
    expect(asMap(r.parts)).toEqual({ groceries: ETB(1200), dining: ETB(600), transport: ETB(200) });
  });

  it('keeps the top 6 categories and merges the rest into other', () => {
    const d = new Date(2026, 11, 10);
    const s = state(
      [],
      [
        tx('groceries', d, 800),
        tx('dining', d, 700),
        tx('transport', d, 600),
        tx('utilities', d, 500),
        tx('health', d, 400),
        tx('fees', d, 300),
        tx('transfers', d, 200),
        tx('unknown-category', d, 100), // counted as other
      ]
    );
    const parts = suggestBudgetSplit(s, ETB(3600), NOW);
    expect(asMap(parts)).toEqual({
      groceries: ETB(800),
      dining: ETB(700),
      transport: ETB(600),
      utilities: ETB(500),
      health: ETB(400),
      fees: ETB(300),
      other: ETB(300),
    });
  });

  it('adds merged spending to other when other is already in the top 6', () => {
    const d = new Date(2026, 11, 10);
    const s = state([], [tx('other', d, 900), tx('groceries', d, 800), tx('dining', d, 700), tx('transport', d, 600), tx('utilities', d, 500), tx('health', d, 400), tx('fees', d, 100)]);
    const parts = suggestBudgetSplit(s, ETB(4000), NOW);
    expect(parts).toHaveLength(6);
    expect(asMap(parts).other).toBe(ETB(1000));
    expect(total(parts)).toBe(ETB(4000));
  });

  it('uses default weights when there is no history', () => {
    const r = suggestBudgetSplitWithSource(state([]), ETB(1000), NOW);
    expect(r.source).toBe('default');
    expect(asMap(r.parts)).toEqual({ groceries: ETB(300), dining: ETB(150), transport: ETB(150), utilities: ETB(150), health: ETB(100), other: ETB(150) });
  });

  it('rounds to whole birr and sums exactly even for odd totals', () => {
    const parts = suggestBudgetSplit(state([]), 100150, NOW); // ETB 1,001.50
    expect(total(parts)).toBe(100150);
    parts.slice(1).forEach((p) => expect(p.limit % 100).toBe(0));
    expect(parts[0]).toEqual({ categoryId: 'groceries', limit: 30150 });

    const odd = suggestBudgetSplit(state([]), ETB(997), NOW);
    expect(total(odd)).toBe(ETB(997));
    odd.forEach((p) => expect(p.limit % 100).toBe(0));
  });

  it('never returns zero or negative limits', () => {
    const d = new Date(2026, 11, 10);
    const s = state([], [tx('groceries', d, 100000), tx('dining', d, 1)]);
    const parts = suggestBudgetSplit(s, ETB(50), NOW);
    expect(parts).toEqual([{ categoryId: 'groceries', limit: ETB(50) }]);
    expect(suggestBudgetSplit(s, 0, NOW)).toEqual([]);
  });
});

describe('actions.applyBudgetSplit', () => {
  it('sets the overall budget and replaces all category limits in one update', () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const store = require('../store') as typeof import('../store');
    store.actions.upsertBudget(null, ETB(1000));
    store.actions.upsertBudget('groceries', ETB(400));
    store.actions.upsertBudget('health', ETB(100));
    const groceriesId = store.getState().budgets.find((b) => b.categoryId === 'groceries')!.id;
    const overallId = store.getState().budgets.find((b) => b.categoryId === null)!.id;

    let updates = 0;
    const off = store.onStateChange(() => (updates += 1));
    store.actions.applyBudgetSplit(ETB(3000), [
      { categoryId: 'groceries', limit: ETB(2000) },
      { categoryId: 'dining', limit: ETB(1000) },
    ]);
    off();

    const budgets = store.getState().budgets;
    expect(updates).toBe(1);
    expect(budgets).toHaveLength(3);
    expect(budgets.find((b) => b.categoryId === null)).toEqual({ id: overallId, categoryId: null, limit: ETB(3000) });
    expect(budgets.find((b) => b.categoryId === 'groceries')).toEqual({ id: groceriesId, categoryId: 'groceries', limit: ETB(2000) });
    expect(budgets.find((b) => b.categoryId === 'dining')?.limit).toBe(ETB(1000));
    expect(budgets.some((b) => b.categoryId === 'health')).toBe(false);
  });
});
