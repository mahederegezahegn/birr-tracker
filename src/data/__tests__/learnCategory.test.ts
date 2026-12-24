import type { AppState, Transaction } from '../types';

// Keep the store in memory: no SQLite / localStorage in unit tests.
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

// eslint-disable-next-line import/first
import { actions, getState, hasRuleFor } from '../store';

const tx = (id: string, extra: Partial<Transaction> = {}): Transaction => ({
  id,
  accountId: 'acc',
  direction: 'debit',
  amount: 10000,
  counterparty: 'Tomoca Coffee Bole',
  categoryId: 'other',
  occurredAt: 1000,
  isInternalTransfer: false,
  source: 'sms',
  ...extra,
});

const cat = (s: AppState, id: string) => s.transactions.find((t) => t.id === id)?.categoryId;

describe('applyRuleToPast', () => {
  beforeEach(() => {
    actions.deleteTransactions(getState().transactions.map((t) => t.id));
    getState().rules.forEach((r) => actions.deleteRule(r.id));
    actions.restoreTransactions([
      tx('a'),
      tx('b', { counterparty: 'TOMOCA COFFEE Piassa', categoryId: 'transfers' }),
      tx('c', { categoryId: 'groceries' }), // user-chosen category: keep
      tx('d', { isInternalTransfer: true, categoryId: 'other' }), // own transfer: keep
      tx('e', { counterparty: 'Shoa Supermarket' }), // other payee: keep
      tx('f', { direction: 'credit', categoryId: 'transfer-in' }), // income: wrong kind for dining
    ]);
  });

  it('moves only default-category, same-kind, matching payees (case-insensitive) and returns the count', () => {
    const moved = actions.applyRuleToPast('tomoca coffee', 'dining');
    expect(moved).toBe(2);
    const s = getState();
    expect(cat(s, 'a')).toBe('dining');
    expect(cat(s, 'b')).toBe('dining');
    expect(cat(s, 'c')).toBe('groceries');
    expect(cat(s, 'd')).toBe('other');
    expect(cat(s, 'e')).toBe('other');
    expect(cat(s, 'f')).toBe('transfer-in');
  });

  it('moves income defaults into an income category', () => {
    expect(actions.applyRuleToPast('Tomoca', 'salary')).toBe(1);
    expect(cat(getState(), 'f')).toBe('salary');
  });

  it('does nothing for blank text or no matches', () => {
    const before = getState();
    expect(actions.applyRuleToPast('   ', 'dining')).toBe(0);
    expect(actions.applyRuleToPast('nobody', 'dining')).toBe(0);
    expect(getState()).toBe(before);
  });

  it('learnCategory saves a rule and reports past rows moved', () => {
    expect(actions.learnCategory('Tomoca Coffee', 'dining')).toBe(2);
    const s = getState();
    expect(s.rules.some((r) => r.contains === 'Tomoca Coffee' && r.categoryId === 'dining')).toBe(true);
    expect(hasRuleFor(s.rules, 'tomoca coffee bole')).toBe(true);
    expect(hasRuleFor(s.rules, 'Shoa Supermarket')).toBe(false);
    expect(hasRuleFor(s.rules, '')).toBe(false);
  });
});
