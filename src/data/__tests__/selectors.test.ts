import { createEmptyState } from '../initial';
import { dailyBudget } from '../selectors';
import type { AppState, Transaction } from '../types';

const ETB = (n: number) => n * 100;

function tx(id: string, at: Date, amount: number, extra: Partial<Transaction> = {}): Transaction {
  return { id, accountId: null, direction: 'debit', amount: ETB(amount), counterparty: id, categoryId: 'other', occurredAt: at.getTime(), isInternalTransfer: false, source: 'manual', ...extra };
}

function state(budget: number | null, txs: Transaction[]): AppState {
  const s = createEmptyState();
  return { ...s, budgets: budget == null ? [] : [{ id: 'b', categoryId: null, limit: ETB(budget) }], transactions: txs };
}

// 10 Dec 2026, 15:00 → 22 days left in December (10th to 31st, today included).
const NOW = new Date(2026, 11, 10, 15, 0).getTime();

describe('dailyBudget', () => {
  it('returns null without an overall monthly budget', () => {
    expect(dailyBudget(state(null, []), NOW)).toBeNull();
  });

  it('splits the whole budget over the remaining days when nothing is spent', () => {
    const d = dailyBudget(state(2200, []), NOW)!;
    expect(d.daysLeft).toBe(22);
    expect(d.allowance).toBe(ETB(100));
    expect(d.remaining).toBe(ETB(100));
    expect(d.level).toBe('ok');
  });

  it('subtracts earlier spending this month, but not today’s, from the pool', () => {
    const d = dailyBudget(
      state(2200, [
        tx('earlier', new Date(2026, 11, 3, 12), 440), // earlier this month
        tx('lastMonth', new Date(2026, 10, 30, 12), 999), // ignored
        tx('today', new Date(2026, 11, 10, 9), 60),
      ]),
      NOW
    )!;
    expect(d.allowance).toBe(ETB(80)); // (2200 - 440) / 22
    expect(d.spentToday).toBe(ETB(60));
    expect(d.remaining).toBe(ETB(20));
    expect(d.ratio).toBeCloseTo(0.75);
    expect(d.monthSpent).toBe(ETB(500));
  });

  it('ignores income and internal transfers', () => {
    const d = dailyBudget(
      state(2200, [
        tx('salary', new Date(2026, 11, 10, 8), 5000, { direction: 'credit' }),
        tx('toWallet', new Date(2026, 11, 10, 8), 300, { isInternalTransfer: true }),
      ]),
      NOW
    )!;
    expect(d.spentToday).toBe(0);
  });

  it('flags the day as over when today exceeds the allowance', () => {
    const d = dailyBudget(state(2200, [tx('big', new Date(2026, 11, 10, 10), 150)]), NOW)!;
    expect(d.remaining).toBe(ETB(-50));
    expect(d.level).toBe('over');
  });

  it('has a zero allowance once the month budget is used up', () => {
    const d = dailyBudget(state(1000, [tx('rent', new Date(2026, 11, 1, 10), 1200), tx('coffee', new Date(2026, 11, 10, 10), 5)]), NOW)!;
    expect(d.allowance).toBe(0);
    expect(d.ratio).toBe(1);
    expect(d.level).toBe('over');
  });
});

describe('dailyBudget rounding and pay periods', () => {
  it('rounds the automatic goal down to whole birr', () => {
    // 2000 / 22 = 90.909… → ETB 90
    const d = dailyBudget(state(2000, []), NOW)!;
    expect(d.allowance).toBe(ETB(90));
    expect(d.allowance % 100).toBe(0);
    expect(d.period).toBe('month');
    expect(d.periodSpent).toBe(d.monthSpent);
  });

  it('keeps a custom goal as typed', () => {
    const s = state(2200, []);
    const d = dailyBudget({ ...s, settings: { ...s.settings, dailyGoal: { day: '2026-12-10', amount: 12345 } } }, NOW)!;
    expect(d.allowance).toBe(12345);
    expect(d.autoAllowance).toBe(ETB(100));
  });

  it('spreads the budget until the next payday in payday mode', () => {
    const base = state(3000, [
      tx('beforePayday', new Date(2026, 10, 24, 12), 700), // previous pay period: ignored
      tx('afterPayday', new Date(2026, 10, 26, 12), 500), // this pay period (last month)
      tx('dec', new Date(2026, 11, 2, 12), 1000),
    ]);
    const s: AppState = { ...base, settings: { ...base.settings, goalPeriod: 'payday', payday: 25 } };
    const d = dailyBudget(s, NOW)!;
    expect(d.period).toBe('payday');
    expect(d.daysLeft).toBe(15); // 10th → 24th
    expect(new Date(d.periodEnd)).toEqual(new Date(2026, 11, 25));
    expect(d.periodSpent).toBe(ETB(1500));
    expect(d.monthSpent).toBe(ETB(1000));
    expect(d.allowance).toBe(ETB(100)); // (3000 - 1500) / 15
  });

  it('falls back to the month when the payday is unknown', () => {
    const base = state(2200, []);
    const d = dailyBudget({ ...base, settings: { ...base.settings, goalPeriod: 'payday', payday: null } }, NOW)!;
    expect(d.period).toBe('month');
    expect(d.daysLeft).toBe(22);
  });
});
