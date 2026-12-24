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
import { actions, getState } from '../store';

const base = (id: string, extra: Partial<Transaction> = {}): Transaction => ({
  id,
  accountId: 'acc',
  direction: 'debit',
  amount: 10000,
  counterparty: id,
  categoryId: 'other',
  occurredAt: 1000,
  isInternalTransfer: false,
  source: 'sms',
  ...extra,
});

function seed(txs: Transaction[]) {
  actions.restoreTransactions(txs);
}

const byId = (s: AppState, id: string) => s.transactions.find((t) => t.id === id);

describe('store transaction actions', () => {
  beforeEach(() => {
    actions.deleteTransactions(getState().transactions.map((t) => t.id));
    seed([base('sms1', { occurredAt: 3000 }), base('cash1', { source: 'manual', accountId: null, occurredAt: 2000 }), base('sms2', { occurredAt: 1000 })]);
  });

  it('deletes and restores (undo) in date order', () => {
    const removed = actions.deleteTransaction('cash1');
    expect(removed?.id).toBe('cash1');
    expect(byId(getState(), 'cash1')).toBeUndefined();
    actions.restoreTransaction(removed!);
    expect(getState().transactions.map((t) => t.id)).toEqual(['sms1', 'cash1', 'sms2']);
    // restoring twice does not duplicate
    actions.restoreTransaction(removed!);
    expect(getState().transactions).toHaveLength(3);
  });

  it('bulk deletes and recategorises', () => {
    actions.recategorizeTransactions(['sms1', 'sms2'], 'groceries');
    expect(byId(getState(), 'sms1')?.categoryId).toBe('groceries');
    expect(byId(getState(), 'cash1')?.categoryId).toBe('other');
    const removed = actions.deleteTransactions(['sms1', 'sms2', 'missing']);
    expect(removed.map((t) => t.id)).toEqual(['sms1', 'sms2']);
    expect(getState().transactions.map((t) => t.id)).toEqual(['cash1']);
  });

  it('edits amount, payee and time of manual entries only', () => {
    actions.editManualTransaction('cash1', { amount: 5050, counterparty: 'Taxi', occurredAt: 4000 });
    expect(byId(getState(), 'cash1')).toMatchObject({ amount: 5050, counterparty: 'Taxi', occurredAt: 4000 });
    expect(getState().transactions[0].id).toBe('cash1');
    actions.editManualTransaction('sms1', { amount: 1 });
    expect(byId(getState(), 'sms1')?.amount).toBe(10000);
    actions.editManualTransaction('cash1', { amount: -5 });
    expect(byId(getState(), 'cash1')?.amount).toBe(5050);
  });
});
