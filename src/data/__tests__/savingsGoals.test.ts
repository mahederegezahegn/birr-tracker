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
// eslint-disable-next-line import/first
import { dismissedRecurring } from '../recurring';

describe('savings goal actions', () => {
  it('creates, funds, edits and deletes a goal', () => {
    const id = actions.addSavingsGoal({ name: '  Phone ', icon: '📱', target: 2_000_000, deadline: null })!;
    expect(getState().savingsGoals).toHaveLength(1);
    expect(getState().savingsGoals[0]).toMatchObject({ id, name: 'Phone', saved: 0, target: 2_000_000 });

    expect(actions.addToSavings(id, 500_000)!.saved).toBe(500_000);
    expect(actions.addToSavings(id, -900_000)!.saved).toBe(0); // never below zero

    actions.updateSavingsGoal(id, { target: 1_000_000, name: 'New phone' });
    expect(getState().savingsGoals[0]).toMatchObject({ name: 'New phone', target: 1_000_000 });
    actions.updateSavingsGoal(id, { target: -5 }); // ignored
    expect(getState().savingsGoals[0].target).toBe(1_000_000);

    const removed = actions.deleteSavingsGoal(id)!;
    expect(getState().savingsGoals).toHaveLength(0);
    actions.restoreSavingsGoal(removed);
    expect(getState().savingsGoals[0].id).toBe(id);
    actions.deleteSavingsGoal(id);
  });

  it('rejects invalid goals', () => {
    expect(actions.addSavingsGoal({ name: ' ', target: 100 })).toBeNull();
    expect(actions.addSavingsGoal({ name: 'x', target: 0 })).toBeNull();
    expect(actions.addSavingsGoal({ name: 'x', target: 10.5 })).toBeNull();
    expect(getState().savingsGoals).toHaveLength(0);
  });

  it('stores recurring dismissals in tipsSeen and restores them', () => {
    actions.dismissRecurring('landlord|monthly');
    actions.dismissRecurring('landlord|monthly');
    actions.dismissRecurring('dstv|monthly');
    expect(dismissedRecurring(getState())).toEqual(['landlord|monthly', 'dstv|monthly']);
    actions.restoreRecurring(['dstv|monthly']);
    expect(dismissedRecurring(getState())).toEqual(['landlord|monthly']);
    actions.restoreRecurring();
    expect(dismissedRecurring(getState())).toEqual([]);
  });
});
