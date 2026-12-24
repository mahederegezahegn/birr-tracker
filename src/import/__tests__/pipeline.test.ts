import { DEFAULT_CATEGORIES } from '@/data/demo';
import type { AppState } from '@/data/types';

import { planImport, type RawMessage } from '../pipeline';

let n = 0;
const newId = (p: string) => `${p}${++n}`;

function emptyState(): AppState {
  return {
    settings: { language: 'en', theme: 'system', lockTimeoutSec: 60, biometrics: true, hideBalances: false, hideWidgetSpending: false, dailyGoal: null, morningReminder: true, reminderHour: 8, accent: 'forest', goalPeriod: 'month', payday: null, budgetAlerts: true, eveningSummary: false, eveningHour: 20, weeklyReport: true, tipsSeen: [], smsSeenAt: 0, onboarded: true },
    demoPin: null,
    senders: [],
    accounts: [],
    categories: DEFAULT_CATEGORIES,
    rules: [{ id: 'r1', field: 'counterparty', contains: 'Ethio telecom', categoryId: 'utilities' }],
    transactions: [],
    reviews: [],
    budgets: [],
    savingsGoals: [],
    processedKeys: [],
  };
}

const T0 = new Date(2026, 10, 28, 17, 8).getTime();

// Format of the real samples (personal data replaced).
const teleToCbe: RawMessage = {
  address: '127',
  timestamp: T0,
  body: 'Dear Abebe\nYou have transferred ETB 105.00 successfully from your telebirr account 251911000000 to Commercial Bank of Ethiopia account number 1000000001111 on 28/11/2026 17:08:13. Your telebirr transaction number is DKS0AAAA05 and your bank transaction number is FT26330AAAA5. The service fee is  ETB 2.61 and  15% VAT on the service fee is ETB 0.39. Your current balance is ETB 1,230.43.',
};
const cbeReceived: RawMessage = {
  address: 'CBE',
  timestamp: T0 + 60_000,
  body: 'Dear Abebe Kebede Alemu You have received ETB 105.00 from account 1**9999 (Abebe Kebede Alemu) to your account 1**1111. Your current balance is ETB 2,883.64. Thanks for Banking with CBE. https://mbreciept.cbe.com.et/AAAAAAAAAAAAAA09',
};
const package_: RawMessage = {
  address: '127',
  timestamp: T0 - 3600_000,
  body: 'Dear Abebe\nYou have paid ETB 100.00 for package Voice Monthly for 324 Min +162 Min night package bonus purchase made for 911000000 on 28/11/2026 17:08:52. Your transaction number is  DKS0AAAA03. Your current balance is ETB 1,130.43.',
};
const cbeDebit: RawMessage = { address: 'CBE', timestamp: T0, body: 'Dear Abebe your Account 1**1111 has been debited with ETB 250.00. Your Current Balance is ETB 2,633.64. Thank you for Banking with CBE!' };
const otp: RawMessage = { address: 'CBE', timestamp: T0, body: 'Your verification code is 123456. Never share it.' };
const odd: RawMessage = { address: 'CBE', timestamp: T0, body: 'Dear Customer, your loan repayment request has been received.' };

describe('planImport', () => {
  it('imports, categorizes, tracks balances and skips duplicates on re-scan', () => {
    const state = emptyState();
    const plan = planImport(state, [teleToCbe, package_, otp, odd], newId);
    expect(plan.stats).toEqual({ imported: 2, review: 1, ignored: 1, duplicates: 0 });

    const pkg = plan.transactions.find((t) => t.counterparty.startsWith('Ethio telecom'))!;
    expect(pkg.categoryId).toBe('utilities');
    const transfer = plan.transactions.find((t) => t.amount === 10500)!;
    expect(transfer.fee).toBe(300);
    expect(transfer.categoryId).toBe('transfers');

    const wallet = plan.accounts.find((a) => a.id === 'telebirr:wallet')!;
    expect(wallet.balance).toBe(123043); // newest message wins

    const again = planImport({ ...state, processedKeys: plan.processedKeys }, [teleToCbe, package_, otp, odd], newId);
    expect(again.stats.duplicates).toBe(4);
    expect(again.transactions).toHaveLength(0);
  });

  it('skips the same SMS stamped at a different minute by the live receiver and the inbox scan', () => {
    // This CBE debit carries no bank reference, so dedupe falls back to time + text.
    const live = { ...cbeDebit, timestamp: new Date(2026, 10, 28, 17, 9, 58).getTime() }; // SMS-centre time
    const plan = planImport(emptyState(), [live], newId);
    expect(plan.stats.imported).toBe(1);
    for (const shift of [5_000, 3 * 60_000, -2 * 60_000]) {
      const inbox = { ...live, timestamp: live.timestamp + shift }; // phone receive time
      const again = planImport({ ...emptyState(), processedKeys: plan.processedKeys }, [inbox], newId);
      expect(again.stats.duplicates).toBe(1);
      expect(again.transactions).toHaveLength(0);
    }
  });

  it('still imports an identical text from the same sender much later', () => {
    const plan = planImport(emptyState(), [cbeDebit], newId);
    const later = { ...cbeDebit, timestamp: cbeDebit.timestamp + 30 * 60_000 };
    expect(planImport({ ...emptyState(), processedKeys: plan.processedKeys }, [later], newId).stats.imported).toBe(1);
  });

  it('flags telebirr → own CBE account as an internal transfer', () => {
    const plan = planImport(emptyState(), [teleToCbe, cbeReceived], newId);
    expect(plan.transactions).toHaveLength(2);
    expect(plan.transactions.every((t) => t.isInternalTransfer)).toBe(true);
    expect(plan.accounts.map((a) => a.id).sort()).toEqual(['cbe:1111', 'telebirr:wallet']);
  });

  it('pairs a new credit with an already-imported debit', () => {
    const first = planImport(emptyState(), [teleToCbe], newId);
    const state: AppState = { ...emptyState(), transactions: first.transactions, accounts: first.accounts, processedKeys: first.processedKeys };
    const second = planImport(state, [cbeReceived], newId);
    expect(second.transactions[0].isInternalTransfer).toBe(true);
    expect(second.internalIds).toEqual([first.transactions[0].id]);
  });
});
