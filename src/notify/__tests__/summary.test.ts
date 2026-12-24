import { createEmptyState } from '@/data/initial';
import type { AppState, Settings, Transaction } from '@/data/types';

import { eveningMessage, nextSunday, WEEKLY_URL, weeklyMessage, weekStats } from '../summary';

// i18n imports the store for its hook; keep the native encrypted DB out of this pure test.
jest.mock('@/data/store', () => ({ useApp: jest.fn() }));

const ETB = (n: number) => n * 100;

function tx(id: string, at: Date, amount: number, categoryId = 'other'): Transaction {
  return { id, accountId: null, direction: 'debit', amount: ETB(amount), counterparty: id, categoryId, occurredAt: at.getTime(), isInternalTransfer: false, source: 'manual' };
}

function state(budget: number | null, txs: Transaction[], settings: Partial<Settings> = {}): AppState {
  const s = createEmptyState();
  return {
    ...s,
    settings: { ...s.settings, ...settings },
    budgets: budget == null ? [] : [{ id: 'b', categoryId: null, limit: ETB(budget) }],
    transactions: txs,
  };
}

// Sunday 20 Dec 2026, 20:00.
const SUNDAY_EVENING = new Date(2026, 11, 20, 20, 0).getTime();

describe('nextSunday', () => {
  it('finds the coming Sunday at the hour', () => {
    const wed = new Date(2026, 11, 16, 10).getTime();
    expect(new Date(nextSunday(wed, 20)).toString()).toBe(new Date(2026, 11, 20, 20).toString());
    // Sunday after the hour → next week.
    expect(new Date(nextSunday(new Date(2026, 11, 20, 21).getTime(), 20)).getDate()).toBe(27);
    // Sunday before the hour → today.
    expect(new Date(nextSunday(new Date(2026, 11, 20, 9).getTime(), 20)).getDate()).toBe(20);
  });
});

describe('eveningMessage', () => {
  it('cheers when nothing was spent', () => {
    expect(eveningMessage(state(3100, []), SUNDAY_EVENING).title).toBe('No spending recorded today 🎉');
  });

  it('shows spent vs goal and the top category', () => {
    const s = state(null, [tx('a', new Date(2026, 11, 20, 9), 300), tx('b', new Date(2026, 11, 20, 13), 50)], {
      dailyGoal: { day: '2026-12-20', amount: ETB(400) },
    });
    const cat = s.categories.find((c) => c.id === 'other');
    const m = eveningMessage(s, SUNDAY_EVENING);
    expect(m.title).toBe('Today you spent ETB 350 of your ETB 400 goal');
    expect(m.body).toBe(`Top category: ${cat?.nameEn ?? 'other'} (ETB 350). ETB 50 under your goal.`);
  });

  it('shows no amounts in privacy mode', () => {
    const m = eveningMessage(state(3100, [tx('a', new Date(2026, 11, 20, 9), 300)], { hideWidgetSpending: true }), SUNDAY_EVENING);
    expect(m.title + m.body).not.toMatch(/ETB/);
  });
});

describe('weeklyMessage', () => {
  const txs = [
    tx('a', new Date(2026, 11, 15, 12), 600), // this week (Mon 14 – Sun 20)
    tx('b', new Date(2026, 11, 18, 12), 300),
    tx('c', new Date(2026, 11, 9, 12), 1000), // last week
  ];

  it('compares with last week', () => {
    const w = weekStats(state(null, txs), SUNDAY_EVENING);
    expect(w.spent).toBe(ETB(900));
    expect(w.lastWeek).toBe(ETB(1000));
    expect(w.changePct).toBe(-10);
    const m = weeklyMessage(state(null, txs), SUNDAY_EVENING);
    expect(m.title).toBe('This week: ETB 900 spent');
    expect(m.body).toMatch(/^10% less than last week\. Top category: .+\.$/);
    expect(m.data.url).toBe(WEEKLY_URL);
  });

  it('counts days under goal with a monthly budget', () => {
    const w = weekStats(state(31000, txs), SUNDAY_EVENING);
    expect(w.daysWithGoal).toBe(7);
    expect(w.daysUnder).toBe(7);
  });

  it('shows no amounts in privacy mode', () => {
    const m = weeklyMessage(state(null, txs, { hideWidgetSpending: true }), SUNDAY_EVENING);
    expect(m.title + m.body).not.toMatch(/ETB/);
  });
});
