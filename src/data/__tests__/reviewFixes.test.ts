import { DEFAULT_CATEGORIES } from '../demo';
import { detectRecurring } from '../recurring';
import { findRule, ruleMatches } from '../rules';
import type { AppState, Rule, Transaction } from '../types';

jest.mock('../persistence', () => {
  const { createEmptyState } = jest.requireActual('../initial');
  return {
    persistence: {
      kind: 'demo',
      initialState: () => createEmptyState(),
      load: async () => null,
      save: async () => undefined,
      wipe: async () => createEmptyState(),
      isEncrypted: () => false,
      resetReason: () => null,
    },
  };
});

/* eslint-disable import/first */
import { isFallbackName, planImport } from '@/import/pipeline';

import { actions, getState, hasRuleFor } from '../store';
/* eslint-enable import/first */

const rule = (contains: string, categoryId: string): Rule => ({ id: `r-${contains}`, field: 'counterparty', contains, categoryId });

const tx = (id: string, extra: Partial<Transaction> = {}): Transaction => ({
  id,
  accountId: 'acc',
  direction: 'debit',
  amount: 10000,
  counterparty: 'Abebe Kebede',
  categoryId: 'other',
  occurredAt: 1000,
  isInternalTransfer: false,
  source: 'sms',
  ...extra,
});

const reset = (txs: Transaction[]) => {
  actions.deleteTransactions(getState().transactions.map((t) => t.id));
  getState().rules.forEach((r) => actions.deleteRule(r.id));
  actions.restoreTransactions(txs);
};
const cat = (id: string) => getState().transactions.find((t) => t.id === id)?.categoryId;

describe('ruleMatches (word boundaries, min length)', () => {
  it('matches whole words case-insensitively', () => {
    expect(ruleMatches(rule('Cafe', 'dining'), 'Kaldis CAFE Bole')).toBe(true);
    expect(ruleMatches(rule('Cafe', 'dining'), 'Cafeteria Addis')).toBe(false);
    expect(ruleMatches(rule('Ride', 'transport'), 'Pride Hotel')).toBe(false);
    expect(ruleMatches(rule('tomoca coffee', 'dining'), 'Tomoca  Coffee Piassa')).toBe(true);
    expect(ruleMatches(rule('ቶሞካ', 'dining'), 'ቶሞካ ቡና')).toBe(true);
    expect(ruleMatches(rule('ቶሞካ', 'dining'), 'ቶሞካቡና')).toBe(false);
  });
  it('ignores rules shorter than 3 non-space characters', () => {
    expect(ruleMatches(rule('Ab', 'dining'), 'Ab Shop')).toBe(false);
    expect(ruleMatches(rule(' a b ', 'dining'), 'a b')).toBe(false);
    actions.addRule('Ab', 'dining');
    expect(getState().rules.some((r) => r.contains === 'Ab')).toBe(false);
    expect(actions.applyRuleToPast('Ab', 'dining')).toBe(0);
  });
  it('hasRuleFor uses word matching', () => {
    expect(hasRuleFor([rule('Cafe', 'dining')], 'Cafeteria')).toBe(false);
    expect(hasRuleFor([rule('Cafe', 'dining')], 'Blue Cafe')).toBe(true);
  });
});

describe('rules respect direction', () => {
  it('findRule only applies expense rules to debits and income rules to credits', () => {
    const rules = [rule('Abebe', 'dining'), rule('Abebe', 'salary')];
    expect(findRule(rules, DEFAULT_CATEGORIES, 'Abebe Kebede', 'debit')?.categoryId).toBe('dining');
    expect(findRule(rules, DEFAULT_CATEGORIES, 'Abebe Kebede', 'credit')?.categoryId).toBe('salary');
    expect(findRule([rule('Abebe', 'dining')], DEFAULT_CATEGORIES, 'Abebe Kebede', 'credit')).toBeUndefined();
  });

  it('addRule does not move credits into an expense category', () => {
    reset([tx('d'), tx('c', { direction: 'credit', categoryId: 'other' })]);
    actions.addRule('Abebe', 'dining');
    expect(cat('d')).toBe('dining');
    expect(cat('c')).toBe('other');
  });

  it('import does not put a credit into an expense category', () => {
    const s: AppState = { ...getState(), rules: [rule('Abebe Kebede', 'dining')], transactions: [], processedKeys: [], accounts: [] };
    let n = 0;
    const plan = planImport(
      s,
      [{ address: 'CBE', timestamp: 5_000_000, body: 'Dear Abebe You have received ETB 105.00 from account 1**9999 (Abebe Kebede) to your account 1**1111. Your current balance is ETB 2,883.64.' }],
      (p) => `${p}${++n}`
    );
    expect(plan.transactions[0].direction).toBe('credit');
    expect(plan.transactions[0].categoryId).toBe('transfer-in');
  });

  it('manual review resolution uses only direction-matching rules', () => {
    reset([]);
    actions.addRule('Abebe', 'dining');
    actions.resolveReview({ id: 'rv1', senderKey: 'x', senderLabel: 'X', body: 'b', receivedAt: 1 }, { amount: 100, direction: 'credit', counterparty: 'Abebe' });
    expect(getState().transactions[0].categoryId).toBe('transfer-in');
  });
});

describe('isFallbackName', () => {
  it('recognises generated payee names only', () => {
    for (const n of ['CBE transfer', 'telebirr payment', 'ATM withdrawal', 'Awash deposit', 'Other fee', 'Airtime', 'Salary']) expect(isFallbackName(n)).toBe(true);
    for (const n of ['Abebe Kebede', 'Tomoca Coffee', 'Shoa transfer']) expect(isFallbackName(n)).toBe(false);
  });
});

describe('unmarking an internal transfer', () => {
  it('moves it back to the default category for its direction', () => {
    reset([tx('d', { isInternalTransfer: true, categoryId: 'internal' }), tx('c', { direction: 'credit', isInternalTransfer: true, categoryId: 'internal' })]);
    actions.updateTransaction('d', { isInternalTransfer: false });
    actions.updateTransaction('c', { categoryId: 'internal', isInternalTransfer: false });
    expect(cat('d')).toBe('other');
    expect(cat('c')).toBe('transfer-in');
    expect(getState().transactions.every((t) => !t.isInternalTransfer)).toBe(true);
  });
});

describe('bill detection exclusions', () => {
  const NOW = new Date(2026, 11, 20, 12).getTime();
  const at = (m: number, d: number) => new Date(2026, m, d, 10).getTime();
  it('never treats ATM withdrawals or generated names as bills', () => {
    const txs = [8, 9, 10, 11].flatMap((m) => [
      tx(`atm${m}`, { counterparty: 'ATM withdrawal', occurredAt: at(m, 5), amount: 200000 }),
      tx(`cbe${m}`, { counterparty: 'CBE transfer', occurredAt: at(m, 12), amount: 50000, categoryId: 'transfers' }),
    ]);
    expect(detectRecurring(txs, NOW)).toEqual([]);
  });
  it('needs 3 months for transfers to a person', () => {
    const two = [10, 11].map((m) => tx(`p${m}`, { counterparty: 'Abebe Kebede', occurredAt: at(m, 5), amount: 300000, categoryId: 'transfers' }));
    expect(detectRecurring(two, NOW)).toEqual([]);
    const three = [9, 10, 11].map((m) => tx(`q${m}`, { counterparty: 'Abebe Kebede', occurredAt: at(m, 5), amount: 300000, categoryId: 'transfers' }));
    expect(detectRecurring(three, NOW)).toHaveLength(1);
  });
});
