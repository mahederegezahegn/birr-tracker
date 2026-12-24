import { createEmptyState } from '@/data/initial';
import type { AppState, Transaction } from '@/data/types';

import { pendingBudgetAlerts } from '../alerts';

const mockState: { current: AppState } = { current: createEmptyState() };
const mockUpdate = jest.fn();
jest.mock('@/data/store', () => ({
  useApp: jest.fn(),
  getState: () => mockState.current,
  actions: { updateSettings: (p: object) => mockUpdate(p) },
}));
jest.mock('../schedule', () => ({ sendBudgetAlerts: jest.fn() }));

/* eslint-disable import/first */
import { checkBudgetAlerts } from '../run';
import { sendBudgetAlerts } from '../schedule';
/* eslint-enable import/first */

const ETB = (n: number) => n * 100;
const tx = (id: string, amount: number, at: Date): Transaction => ({ id, accountId: null, direction: 'debit', amount: ETB(amount), counterparty: id, categoryId: 'other', occurredAt: at.getTime(), isInternalTransfer: false, source: 'manual' });

describe('overall budget alert period', () => {
  // 20 Dec 2026; payday the 25th → pay period 25 Nov – 24 Dec.
  const NOW = new Date(2026, 11, 20, 12).getTime();
  const base = createEmptyState();
  const s = (goalPeriod: 'month' | 'payday'): AppState => ({
    ...base,
    settings: { ...base.settings, goalPeriod, payday: 25, budgetAlerts: true, tipsSeen: [] },
    budgets: [{ id: 'o', categoryId: null, limit: ETB(1000) }],
    transactions: [tx('nov', 900, new Date(2026, 10, 27, 12)), tx('dec', 200, new Date(2026, 11, 5, 12))],
  });
  it('uses the pay period when goalPeriod is payday', () => {
    expect(pendingBudgetAlerts(s('payday'), NOW).map((a) => a.threshold)).toEqual([100]);
  });
  it('uses the calendar month otherwise', () => {
    expect(pendingBudgetAlerts(s('month'), NOW)).toEqual([]);
  });
});

describe('checkBudgetAlerts', () => {
  it('merges sent keys into the CURRENT tipsSeen', async () => {
    const base = createEmptyState();
    mockState.current = { ...base, settings: { ...base.settings, tipsSeen: ['old'] } };
    (sendBudgetAlerts as jest.Mock).mockImplementation(async () => {
      // Another tip is saved while the notification is being shown.
      mockState.current = { ...mockState.current, settings: { ...mockState.current.settings, tipsSeen: ['old', 'newTip'] } };
      return [{ key: `alert:${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}:overall:80`, threshold: 80, title: '', body: '', data: { url: '/' } }];
    });
    await checkBudgetAlerts();
    const saved: string[] = mockUpdate.mock.calls[0][0].tipsSeen;
    expect(saved).toEqual(expect.arrayContaining(['old', 'newTip']));
    expect(saved.some((k) => k.endsWith(':overall:80'))).toBe(true);
  });
});
