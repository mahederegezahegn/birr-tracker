import { createEmptyState } from '../initial';
import { computeInsights, type InsightFormat } from '../insights';
import type { AppState, Transaction } from '../types';

const ETB = (n: number) => n * 100;
let n = 0;
function tx(counterparty: string, at: Date, amount: number, extra: Partial<Transaction> = {}): Transaction {
  return { id: `i${++n}`, accountId: null, direction: 'debit', amount: ETB(amount), counterparty, categoryId: 'dining', occurredAt: at.getTime(), isInternalTransfer: false, source: 'manual', ...extra };
}
const fmt: InsightFormat = {
  money: (a) => `ETB ${a / 100}`,
  categoryName: (id) => id,
  monthName: (m) => `M${m.month + 1}`,
  weekdayName: (d) => `D${d}`,
  date: (t) => new Date(t).toISOString().slice(0, 10),
};
const NOW = new Date(2026, 11, 10, 20).getTime(); // 10 Dec 2026, evening
const DEC = { year: 2026, month: 11 };

function state(txs: Transaction[], budget: number | null = null): AppState {
  const s = createEmptyState();
  return { ...s, transactions: txs, budgets: budget == null ? [] : [{ id: 'b', categoryId: null, limit: ETB(budget) }] };
}

const byKey = (list: ReturnType<typeof computeInsights>, key: string) => list.find((i) => i.key === key);

describe('computeInsights', () => {
  it('compares a category with the same days of last month', () => {
    const txs = [
      tx('Cafe', new Date(2026, 10, 3), 1000), // Nov 1-10: 1000
      tx('Cafe', new Date(2026, 10, 20), 5000), // after Nov 10: not compared
      tx('Cafe', new Date(2026, 11, 3), 1230),
    ];
    const ins = byKey(computeInsights(state(txs), DEC, fmt, NOW), 'insCategoryUp')!;
    expect(ins.vars).toEqual({ category: 'dining', pct: 23, month: 'M11' });
  });

  it('reports average vs goal, days under goal and the streak', () => {
    // Budget 3100 → ETB 100/day. Spend 300 on Dec 1 only.
    const list = computeInsights(state([tx('Big', new Date(2026, 11, 1, 12), 300)], 3100), DEC, fmt, NOW);
    expect(byKey(list, 'insAvgUnderGoal')!.vars).toEqual({ avg: 'ETB 30', goal: 'ETB 100' });
    expect(byKey(list, 'insDaysUnderGoal')!.vars).toEqual({ n: 9, total: 10 });
    expect(byKey(list, 'insStreak')!.vars).toEqual({ n: 9 });
  });

  it('computes the savings rate and top merchant', () => {
    const list = computeInsights(state([tx('Shoa', new Date(2026, 11, 2), 2500), tx('Cafe', new Date(2026, 11, 3), 500), tx('Employer', new Date(2026, 11, 1), 10000, { direction: 'credit', categoryId: 'salary' })]), DEC, fmt, NOW);
    expect(byKey(list, 'insSavingsRate')!.vars.pct).toBe(70);
    expect(byKey(list, 'insTopMerchant')!.vars).toMatchObject({ name: 'Shoa', n: 1, pct: 83 });
  });

  it('flags an overspent month and an unusual payment', () => {
    const txs: Transaction[] = [];
    for (let d = 1; d <= 30; d++) txs.push(tx('Cafe', new Date(2026, 10, d), 100));
    txs.push(tx('Car repair', new Date(2026, 11, 4), 9000), tx('Employer', new Date(2026, 11, 1), 1000, { direction: 'credit' }));
    const list = computeInsights(state(txs), DEC, fmt, NOW);
    expect(byKey(list, 'insOverspentIncome')).toBeDefined();
    expect(byKey(list, 'insUnusual')!.vars).toMatchObject({ name: 'Car repair', times: 90 });
    expect(byKey(list, 'insTopWeekday')).toBeDefined();
  });

  it('returns nothing for a future month', () => {
    expect(computeInsights(state([]), { year: 2027, month: 0 }, fmt, NOW)).toEqual([]);
  });
});
