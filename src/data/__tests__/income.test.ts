import { daysUntilPayday, detectSalary, nextPayday, payPeriod, paydayDay } from '../income';
import { createEmptyState } from '../initial';
import type { AppState, Transaction } from '../types';

const ETB = (n: number) => n * 100;
let n = 0;
function credit(counterparty: string, at: Date, amount: number, extra: Partial<Transaction> = {}): Transaction {
  return { id: `c${++n}`, accountId: 'a', direction: 'credit', amount: ETB(amount), counterparty, categoryId: 'transfer-in', occurredAt: at.getTime(), isInternalTransfer: false, source: 'sms', ...extra };
}
const NOW = new Date(2026, 11, 10, 15).getTime(); // 10 Dec 2026

function state(txs: Transaction[], payday: number | null = null): AppState {
  const s = createEmptyState();
  return { ...s, transactions: txs, settings: { ...s.settings, payday } };
}

describe('detectSalary', () => {
  it('uses credits categorised as salary', () => {
    const r = detectSalary([credit('Monthly Salary', new Date(2026, 10, 25, 9), 32000, { categoryId: 'salary' })], NOW)!;
    expect(r.day).toBe(25);
    expect(r.amount).toBe(ETB(32000));
  });

  it('finds large monthly credits from the same payer', () => {
    const txs = [
      credit('ABC Trading PLC', new Date(2026, 8, 28), 20000),
      credit('ABC Trading P.L.C', new Date(2026, 9, 29), 20500),
      credit('ABC Trading PLC', new Date(2026, 10, 27), 20000),
      credit('Mom', new Date(2026, 10, 3), 500),
    ];
    const r = detectSalary(txs, NOW)!;
    expect(r.payer).toContain('ABC');
    expect(r.day).toBe(28);
    expect(r.months).toBe(3);
  });

  it('ignores small, irregular and internal credits', () => {
    const txs = [
      credit('Friend', new Date(2026, 9, 5), 800),
      credit('Friend', new Date(2026, 10, 5), 800),
      credit('Sale', new Date(2026, 9, 2), 15000),
      credit('Sale', new Date(2026, 10, 20), 15000),
      credit('From CBE', new Date(2026, 9, 1), 50000, { isInternalTransfer: true }),
      credit('From CBE', new Date(2026, 10, 1), 50000, { isInternalTransfer: true }),
    ];
    expect(detectSalary(txs, NOW)).toBeNull();
  });
});

describe('payday dates', () => {
  it('builds the pay period around today', () => {
    const p = payPeriod(25, NOW);
    expect(new Date(p.start)).toEqual(new Date(2026, 10, 25));
    expect(new Date(p.end)).toEqual(new Date(2026, 11, 25));
    const onPayday = payPeriod(10, NOW);
    expect(new Date(onPayday.start)).toEqual(new Date(2026, 11, 10));
    expect(new Date(onPayday.end)).toEqual(new Date(2027, 0, 10));
  });

  it('clamps day 31 to short months', () => {
    const p = payPeriod(31, new Date(2027, 1, 10).getTime());
    expect(new Date(p.end)).toEqual(new Date(2027, 1, 28));
  });

  it('prefers the payday the user set over the detected one', () => {
    const txs = [credit('Monthly Salary', new Date(2026, 10, 25, 9), 32000, { categoryId: 'salary' })];
    expect(paydayDay(state(txs), NOW)).toBe(25);
    expect(paydayDay(state(txs, 1), NOW)).toBe(1);
    expect(daysUntilPayday(state(txs), NOW)).toBe(15);
    expect(new Date(nextPayday(state(txs), NOW)!)).toEqual(new Date(2026, 11, 25));
    expect(nextPayday(state([]), NOW)).toBeNull();
  });
});
