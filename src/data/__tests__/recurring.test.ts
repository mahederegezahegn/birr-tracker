import { billsSummary, detectRecurring, normalizeCounterparty, typicalDay } from '../recurring';
import type { Transaction } from '../types';

const ETB = (n: number) => n * 100;
let n = 0;
function tx(counterparty: string, at: Date, amount: number, extra: Partial<Transaction> = {}): Transaction {
  return { id: `t${++n}`, accountId: 'a', direction: 'debit', amount: ETB(amount), counterparty, categoryId: 'utilities', occurredAt: at.getTime(), isInternalTransfer: false, source: 'sms', ...extra };
}

// 20 Dec 2026
const NOW = new Date(2026, 11, 20, 12).getTime();

describe('normalizeCounterparty', () => {
  it('drops digits, refs and company suffixes', () => {
    expect(normalizeCounterparty('EEU Electricity Bill #4821')).toBe('eeu electricity');
    expect(normalizeCounterparty('Ethio Telecom PLC')).toBe('ethio telecom');
    expect(normalizeCounterparty('ኢትዮ ቴሌኮም 123')).toBe('ኢትዮ ቴሌኮም');
  });
});

describe('typicalDay', () => {
  it('wraps around month end', () => {
    const r = typicalDay([new Date(2026, 8, 30).getTime(), new Date(2026, 10, 1).getTime(), new Date(2026, 9, 31).getTime()]);
    expect([30, 31, 1]).toContain(r.day);
    expect(r.spread).toBeLessThanOrEqual(2);
  });
});

describe('detectRecurring', () => {
  it('finds monthly rent paid around the 5th, already paid this month', () => {
    const txs = [5, 6, 4, 5].map((d, i) => tx('Landlord Abebe', new Date(2026, 8 + i, d, 10), 8000 + i * 50, { categoryId: 'transfers' }));
    const [r] = detectRecurring(txs, NOW);
    expect(r.cadence).toBe('monthly');
    expect(r.day).toBe(5);
    expect(r.paidThisPeriod).toBe(true);
    expect(r.status).toBe('paid');
    expect(new Date(r.nextDue).getMonth()).toBe(0); // January
    expect(r.amount).toBeGreaterThanOrEqual(ETB(8000));
  });

  it('marks a monthly bill as due when this month is not paid yet', () => {
    const txs = [26, 27, 25].map((d, i) => tx('DSTV Ethiopia', new Date(2026, 8 + i, d, 10), 1200));
    const [r] = detectRecurring(txs, NOW);
    expect(r.paidThisPeriod).toBe(false);
    expect(new Date(r.nextDue).getDate()).toBe(26);
    expect(r.status).toBe('upcoming');
    expect(billsSummary([r], NOW).dueThisMonth).toBe(ETB(1200));
  });

  it('flags an overdue bill', () => {
    const txs = [10, 11, 10].map((d, i) => tx('AAWSA Water', new Date(2026, 8 + i, d, 10), 300));
    const [r] = detectRecurring(txs, NOW);
    expect(r.status).toBe('overdue');
  });

  it('ignores amounts that differ by more than 15%', () => {
    const txs = [tx('Shop', new Date(2026, 9, 5), 1000), tx('Shop', new Date(2026, 10, 5), 1500), tx('Shop', new Date(2026, 11, 5), 2200)];
    expect(detectRecurring(txs, NOW)).toEqual([]);
  });

  it('ignores scattered days and everyday merchants', () => {
    const scattered = [2, 18, 9].map((d, i) => tx('Random', new Date(2026, 8 + i, d), 500));
    const coffee: Transaction[] = [];
    for (let d = 0; d < 100; d++) coffee.push(tx('Tomoca Coffee', new Date(NOW - d * 86400000), 200 + (d % 5) * 10, { categoryId: 'dining' }));
    expect(detectRecurring([...scattered, ...coffee], NOW)).toEqual([]);
  });

  it('finds weekly payments', () => {
    const txs = [0, 7, 14, 21, 28].map((d) => tx('Sunday School', new Date(NOW - (d + 1) * 86400000), 150));
    const [r] = detectRecurring(txs, NOW);
    expect(r.cadence).toBe('weekly');
    expect(r.paidThisPeriod).toBe(true);
  });

  it('skips dismissed payments, transfers between own accounts and income', () => {
    const rent = [5, 5, 5].map((d, i) => tx('Landlord', new Date(2026, 9 + i, d), 8000));
    const own = [5, 5, 5].map((d, i) => tx('To telebirr', new Date(2026, 9 + i, d), 1000, { isInternalTransfer: true }));
    const salary = [25, 25, 25].map((d, i) => tx('Employer', new Date(2026, 8 + i, d), 30000, { direction: 'credit' }));
    const found = detectRecurring([...rent, ...own, ...salary], NOW);
    expect(found.map((r) => r.name)).toEqual(['Landlord']);
    expect(detectRecurring(rent, NOW, [found[0].key])).toEqual([]);
  });

  it('drops payments that stopped', () => {
    const txs = [5, 5, 5].map((d, i) => tx('Old gym', new Date(2026, 5 + i, d), 900));
    expect(detectRecurring(txs, NOW)).toEqual([]);
  });
});
