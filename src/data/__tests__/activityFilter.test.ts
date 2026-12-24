import { buildSections, DEFAULT_FILTER, filterTransactions, isFilterActive, matchesQuery, rangeBounds, smsToday, summarize, type ActivityFilter } from '../activityFilter';
import type { Transaction } from '../types';

const ETB = (n: number) => n * 100;
// Thursday 10 Dec 2026, 15:00 local.
const NOW = new Date(2026, 11, 10, 15, 0).getTime();

function tx(id: string, at: Date, amount: number, extra: Partial<Transaction> = {}): Transaction {
  return { id, accountId: 'acc-cbe', direction: 'debit', amount: ETB(amount), counterparty: id, categoryId: 'other', occurredAt: at.getTime(), isInternalTransfer: false, source: 'sms', ...extra };
}

const TXS: Transaction[] = [
  tx('Kaldis Coffee', new Date(2026, 11, 10, 9), 250, { categoryId: 'dining', note: 'team breakfast' }),
  tx('Salary', new Date(2026, 11, 9, 8), 20000, { direction: 'credit', categoryId: 'salary' }),
  tx('Minibus', new Date(2026, 11, 9, 7), 15, { accountId: null, source: 'manual', categoryId: 'transport' }),
  tx('Own telebirr', new Date(2026, 11, 7, 12), 1000, { accountId: 'acc-tb', isInternalTransfer: true, categoryId: 'internal' }),
  tx('Shoa Supermarket', new Date(2026, 10, 20, 18), 1250.5, { categoryId: 'groceries', fee: ETB(2) }),
];

const f = (patch: Partial<ActivityFilter>): ActivityFilter => ({ ...DEFAULT_FILTER, ...patch });
const ids = (txs: Transaction[]) => txs.map((t) => t.id);

describe('activityFilter', () => {
  it('returns everything newest first by default', () => {
    expect(ids(filterTransactions([...TXS].reverse(), DEFAULT_FILTER, NOW))).toEqual(ids(TXS));
    expect(isFilterActive(DEFAULT_FILTER)).toBe(false);
  });

  it('searches counterparty, note and amount', () => {
    expect(ids(filterTransactions(TXS, f({ query: 'kaldis' }), NOW))).toEqual(['Kaldis Coffee']);
    expect(ids(filterTransactions(TXS, f({ query: 'breakfast' }), NOW))).toEqual(['Kaldis Coffee']);
    expect(ids(filterTransactions(TXS, f({ query: '250' }), NOW))).toEqual(['Kaldis Coffee']);
    // 1,250.50 + 2 fee: both the raw and the effective amount match.
    expect(matchesQuery(TXS[4], '1,250.5')).toBe(true);
    expect(matchesQuery(TXS[4], '1252')).toBe(true);
    expect(isFilterActive(f({ query: 'x' }))).toBe(true);
  });

  it('filters by category, source and cash', () => {
    expect(ids(filterTransactions(TXS, f({ categoryId: 'transport' }), NOW))).toEqual(['Minibus']);
    expect(ids(filterTransactions(TXS, f({ source: 'cash' }), NOW))).toEqual(['Minibus']);
    expect(ids(filterTransactions(TXS, f({ source: 'acc-tb' }), NOW))).toEqual(['Own telebirr']);
  });

  it('filters by flow type', () => {
    expect(ids(filterTransactions(TXS, f({ flow: 'spending' }), NOW))).toEqual(['Kaldis Coffee', 'Minibus', 'Shoa Supermarket']);
    expect(ids(filterTransactions(TXS, f({ flow: 'income' }), NOW))).toEqual(['Salary']);
    expect(ids(filterTransactions(TXS, f({ flow: 'transfers' }), NOW))).toEqual(['Own telebirr']);
  });

  it('filters by date range (weeks start Monday)', () => {
    expect(rangeBounds('week', NOW).start).toBe(new Date(2026, 11, 7).getTime());
    expect(ids(filterTransactions(TXS, f({ range: 'week' }), NOW))).toEqual(['Kaldis Coffee', 'Salary', 'Minibus', 'Own telebirr']);
    expect(ids(filterTransactions(TXS, f({ range: 'month' }), NOW))).toHaveLength(4);
    expect(ids(filterTransactions(TXS, f({ range: 'lastMonth' }), NOW))).toEqual(['Shoa Supermarket']);
  });

  it('sorts by largest effective amount', () => {
    expect(ids(filterTransactions(TXS, f({ sort: 'largest' }), NOW))).toEqual(['Salary', 'Shoa Supermarket', 'Own telebirr', 'Kaldis Coffee', 'Minibus']);
  });

  it('summarizes spending and income, skipping internal transfers', () => {
    expect(summarize(TXS)).toEqual({ spent: ETB(250 + 15 + 1252.5), income: ETB(20000), count: 5 });
  });

  it('groups by day with day totals, or one section when sorted by size', () => {
    const secs = buildSections(filterTransactions(TXS, DEFAULT_FILTER, NOW), 'newest');
    expect(secs.map((s) => s.data.length)).toEqual([1, 2, 1, 1]);
    expect(secs[1]).toMatchObject({ day: new Date(2026, 11, 9).getTime(), spent: ETB(15), income: ETB(20000) });
    expect(secs[2].spent).toBe(0);
    const big = buildSections(filterTransactions(TXS, f({ sort: 'largest' }), NOW), 'largest');
    expect(big).toHaveLength(1);
    expect(big[0].day).toBeNull();
    expect(buildSections([], 'newest')).toEqual([]);
  });

  it('counts SMS transactions from today', () => {
    expect(smsToday(TXS, NOW)).toBe(1);
  });
});
