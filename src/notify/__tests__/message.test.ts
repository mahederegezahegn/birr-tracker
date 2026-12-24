import { createEmptyState } from '@/data/initial';
import type { AppState, Settings, Transaction } from '@/data/types';

import { GOAL_URL, morningMessage, nextMorning } from '../message';

// i18n imports the store for its hook; keep the native encrypted DB out of this pure test.
jest.mock('@/data/store', () => ({ useApp: jest.fn() }));

const ETB = (n: number) => n * 100;

function tx(id: string, at: Date, amount: number): Transaction {
  return { id, accountId: null, direction: 'debit', amount: ETB(amount), counterparty: id, categoryId: 'other', occurredAt: at.getTime(), isInternalTransfer: false, source: 'manual' };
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

// Morning of 10 Dec 2026 → 22 days left (10th to 31st).
const AT = new Date(2026, 11, 10, 8, 0).getTime();
const EARLIER = [tx('a', new Date(2026, 11, 3, 12), 440), tx('b', new Date(2026, 11, 9, 19), 380)];

describe('morningMessage', () => {
  it('shows the projected goal, yesterday and days left', () => {
    // (2200 - 820) / 22 = 62.7 → rounded down to whole birr: ETB 62
    const m = morningMessage(state(2200, EARLIER), AT);
    expect(m.title).toBe('Good morning! Today’s goal: ETB 62');
    expect(m.body).toBe('Yesterday you spent ETB 380. 22 days left this month. Tap to adjust.');
    expect(m.data.url).toBe(GOAL_URL);
  });

  it('says nothing about yesterday when there is no earlier data', () => {
    const m = morningMessage(state(2200, []), AT);
    expect(m.title).toBe('Good morning! Today’s goal: ETB 100');
    expect(m.body).toBe('22 days left this month. Tap to adjust.');
  });

  it('notes a day with no spending', () => {
    const m = morningMessage(state(2200, [tx('a', new Date(2026, 11, 3, 12), 220)]), AT);
    expect(m.body).toContain('No spending recorded yesterday.');
  });

  it('greets a new month without yesterday (last month)', () => {
    const first = new Date(2027, 0, 1, 8).getTime();
    const m = morningMessage(state(3100, [tx('x', new Date(2026, 11, 31, 20), 500)]), first);
    expect(m.title).toBe('Good morning! Today’s goal: ETB 100');
    expect(m.body).toBe('New month: 31 days to go. Tap to adjust.');
  });

  it('reminds to set a goal when there is no budget or goal', () => {
    const m = morningMessage(state(null, EARLIER), AT);
    expect(m.title).toBe('Set today’s spending goal');
    expect(m.body).toContain('Set a monthly budget');
    expect(m.data.url).toBe(GOAL_URL);
  });

  it('uses a custom goal set for that day', () => {
    const m = morningMessage(state(2200, EARLIER, { dailyGoal: { day: '2026-12-10', amount: ETB(450) } }), AT);
    expect(m.title).toBe('Good morning! Today’s goal: ETB 450');
    expect(m.body).toContain('You set this goal yourself.');
  });

  it('uses a custom goal even without a monthly budget', () => {
    const m = morningMessage(state(null, [], { dailyGoal: { day: '2026-12-10', amount: ETB(300) } }), AT);
    expect(m.title).toBe('Good morning! Today’s goal: ETB 300');
    expect(m.body).not.toMatch(/days left/);
  });

  it('ignores a custom goal for another day', () => {
    const m = morningMessage(state(2200, [], { dailyGoal: { day: '2026-12-09', amount: ETB(450) } }), AT);
    expect(m.title).toBe('Good morning! Today’s goal: ETB 100');
  });

  it('hides every amount when widget spending is hidden', () => {
    const m = morningMessage(state(2200, EARLIER, { hideWidgetSpending: true }), AT);
    expect(m.title).toBe('Good morning! Today’s goal is ready');
    expect(`${m.title} ${m.body}`).not.toMatch(/ETB|\d{3}/);
    expect(m.body).toBe('22 days left this month. Tap to see it and adjust.');
  });

  it('says when the monthly budget is used up', () => {
    const m = morningMessage(state(500, EARLIER), AT);
    expect(m.title).toBe('Good morning! This month’s budget is used up');
    expect(m.body).toContain('Tap to set a goal just for today.');
  });

  it('speaks Amharic', () => {
    const m = morningMessage(state(2200, EARLIER, { language: 'am' }), AT);
    expect(m.title).toBe('እንደምን አደሩ! የዛሬ ግብ፦ ETB 62');
    expect(m.body).toContain('ትናንት ETB 380 አውጥተዋል።');
    expect(m.body).toContain('22 ቀናት');
  });
});

describe('nextMorning', () => {
  it('is today when the hour is still ahead', () => {
    expect(nextMorning(new Date(2026, 11, 10, 6, 30).getTime(), 8)).toBe(new Date(2026, 11, 10, 8).getTime());
  });

  it('is tomorrow when the hour has passed (or is now)', () => {
    expect(nextMorning(new Date(2026, 11, 10, 9).getTime(), 8)).toBe(new Date(2026, 11, 11, 8).getTime());
    expect(nextMorning(new Date(2026, 11, 10, 8).getTime(), 8)).toBe(new Date(2026, 11, 11, 8).getTime());
  });

  it('rolls over the end of the month and year', () => {
    expect(nextMorning(new Date(2026, 10, 30, 21).getTime(), 7)).toBe(new Date(2026, 11, 1, 7).getTime());
    expect(nextMorning(new Date(2026, 11, 31, 21).getTime(), 7)).toBe(new Date(2027, 0, 1, 7).getTime());
  });
});
