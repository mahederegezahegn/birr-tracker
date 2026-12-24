import { DEFAULT_CATEGORIES } from './demo';
import type { AppState, Rule } from './types';

/** Sensible starter rules for common Ethiopian merchants; the user can delete or add more. */
export const DEFAULT_RULES: Rule[] = [
  { id: 'r-ethiotel', field: 'counterparty', contains: 'Ethio telecom', categoryId: 'utilities' },
  { id: 'r-airtime', field: 'counterparty', contains: 'Airtime', categoryId: 'utilities' },
  { id: 'r-eeu', field: 'counterparty', contains: 'Electric', categoryId: 'utilities' },
  { id: 'r-feres', field: 'counterparty', contains: 'Feres', categoryId: 'transport' },
  { id: 'r-ride', field: 'counterparty', contains: 'Ride', categoryId: 'transport' },
  { id: 'r-pharmacy', field: 'counterparty', contains: 'Pharmacy', categoryId: 'health' },
  { id: 'r-supermarket', field: 'counterparty', contains: 'Supermarket', categoryId: 'groceries' },
  { id: 'r-cafe', field: 'counterparty', contains: 'Cafe', categoryId: 'dining' },
  { id: 'r-coffee', field: 'counterparty', contains: 'Coffee', categoryId: 'dining' },
];

/** A fresh install on the phone: no data at all until the user imports their SMS. */
export function createEmptyState(): AppState {
  return {
    settings: {
      language: 'en',
      theme: 'system',
      lockTimeoutSec: 60,
      biometrics: true,
      hideBalances: false,
      hideWidgetSpending: false,
      accent: 'forest',
      goalPeriod: 'month',
      payday: null,
      budgetAlerts: true,
      eveningSummary: false,
      eveningHour: 20,
      weeklyReport: true,
      tipsSeen: [],
      smsSeenAt: Date.now(),
      dailyGoal: null,
      morningReminder: true,
      reminderHour: 8,
      onboarded: false,
    },
    demoPin: null,
    senders: [],
    accounts: [],
    categories: DEFAULT_CATEGORIES,
    rules: DEFAULT_RULES,
    transactions: [],
    reviews: [],
    budgets: [],
    savingsGoals: [],
    processedKeys: [],
  };
}
