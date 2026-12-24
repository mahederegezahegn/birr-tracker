/**
 * Demo data for web testing and the "Skip to demo" path.
 * On the phone, Phase 2–3 replace this with the encrypted DB filled from real SMS.
 * All names, numbers and SMS texts here are made up.
 */
import { etb } from './money';
import type { Account, AppState, Budget, Category, ReviewItem, Rule, Sender, Transaction } from './types';

export const DEFAULT_CATEGORIES: Category[] = [
  { id: 'groceries', nameEn: 'Groceries', nameAm: 'ሸቀጣ ሸቀጥ', icon: 'basket-outline', color: '#1E7A3E', kind: 'expense' },
  { id: 'transport', nameEn: 'Transport', nameAm: 'ትራንስፖርት', icon: 'bus', color: '#BA1A1A', kind: 'expense' },
  { id: 'dining', nameEn: 'Dining & Coffee', nameAm: 'ምግብ እና ቡና', icon: 'coffee-outline', color: '#B45309', kind: 'expense' },
  { id: 'utilities', nameEn: 'Utilities & Airtime', nameAm: 'አገልግሎት እና የአየር ሰዓት', icon: 'lightning-bolt-outline', color: '#4D6451', kind: 'expense' },
  { id: 'health', nameEn: 'Health', nameAm: 'ጤና', icon: 'medical-bag', color: '#6B8F71', kind: 'expense' },
  { id: 'fees', nameEn: 'Bank fees', nameAm: 'የባንክ ክፍያ', icon: 'bank-outline', color: '#717970', kind: 'expense' },
  { id: 'transfers', nameEn: 'Transfers to people', nameAm: 'ለሰዎች የተላከ', icon: 'account-arrow-right-outline', color: '#2F6F8F', kind: 'expense' },
  { id: 'other', nameEn: 'Other', nameAm: 'ሌላ', icon: 'dots-horizontal-circle-outline', color: '#A3B8A6', kind: 'expense' },
  { id: 'salary', nameEn: 'Salary', nameAm: 'ደመወዝ', icon: 'cash-plus', color: '#1E7A3E', kind: 'income' },
  { id: 'transfer-in', nameEn: 'Money received', nameAm: 'የተቀበሉት ገንዘብ', icon: 'arrow-down-circle-outline', color: '#1E7A3E', kind: 'income' },
  { id: 'internal', nameEn: 'Own transfer', nameAm: 'የራስ ዝውውር', icon: 'swap-horizontal', color: '#717970', kind: 'expense' },
];

const SENDERS: Sender[] = [
  { key: 'cbe', address: 'CBE', bank: 'cbe', name: 'Commercial Bank (CBE)', count: 164, lastBody: 'Dear Customer, your Account 1****4821 has been debited with ETB 280.00…', enabled: true },
  { key: 'telebirr', address: '127', bank: 'telebirr', name: 'telebirr', count: 118, lastBody: 'You have paid ETB 1,240.00 to Shoa Supermarket…', enabled: true },
  { key: 'awashbank', address: 'AwashBank', bank: 'awash', name: 'Awash Bank', count: 36, lastBody: 'Your account ****7731 was debited ETB 500.00…', enabled: true },
  { key: 'dashenbank', address: 'DashenBank', bank: 'dashen', name: 'Dashen Bank', count: 14, lastBody: 'Dashen: Your acct ****1902 debited Birr 850.00…', enabled: true },
  { key: 'boa', address: 'BOA', bank: 'boa', name: 'Bank of Abyssinia (BOA)', count: 10, lastBody: 'Abyssinia: Transfer of 1,500 ETB to …', enabled: true },
  { key: 'mpesa', address: 'MPESA', bank: 'mpesa', name: 'M-Pesa Ethiopia', count: 3, lastBody: 'Confirmed. ETB 200.00 sent to…', enabled: false },
];

const ACCOUNTS: Account[] = [
  { id: 'acc-cbe', bank: 'cbe', label: 'CBE', masked: '···· 4821', balance: etb(24650), balanceAt: Date.now() },
  { id: 'acc-telebirr', bank: 'telebirr', label: 'telebirr', masked: '···· 0912', balance: etb(8410), balanceAt: Date.now() },
  { id: 'acc-awash', bank: 'awash', label: 'Awash', masked: '···· 7731', balance: etb(12180), balanceAt: Date.now() },
];

const RULES: Rule[] = [
  { id: 'r1', field: 'counterparty', contains: 'Ethio Telecom', categoryId: 'utilities' },
  { id: 'r2', field: 'counterparty', contains: 'Feres', categoryId: 'transport' },
  { id: 'r3', field: 'counterparty', contains: 'Shoa', categoryId: 'groceries' },
];

const BUDGETS: Budget[] = [
  { id: 'b-all', categoryId: null, limit: etb(25000) },
  { id: 'b-transport', categoryId: 'transport', limit: etb(3500) },
  { id: 'b-dining', categoryId: 'dining', limit: etb(4000) },
  { id: 'b-groceries', categoryId: 'groceries', limit: etb(7000) },
  { id: 'b-utilities', categoryId: 'utilities', limit: etb(5000) },
];

/** Small deterministic PRNG so the demo looks the same on every load. */
function rng(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

const MERCHANTS: { name: string; categoryId: string; min: number; max: number; accountId: string | null }[] = [
  { name: 'Shoa Supermarket', categoryId: 'groceries', min: 600, max: 1800, accountId: 'acc-telebirr' },
  { name: 'Queens Supermarket', categoryId: 'groceries', min: 300, max: 1200, accountId: 'acc-cbe' },
  { name: 'Tomoca Coffee', categoryId: 'dining', min: 120, max: 320, accountId: 'acc-cbe' },
  { name: 'Kaldi’s Coffee', categoryId: 'dining', min: 150, max: 450, accountId: 'acc-telebirr' },
  { name: 'Feres Ride', categoryId: 'transport', min: 180, max: 520, accountId: 'acc-telebirr' },
  { name: 'Ride Taxi', categoryId: 'transport', min: 150, max: 400, accountId: 'acc-cbe' },
  { name: 'Ethio Telecom Airtime', categoryId: 'utilities', min: 100, max: 500, accountId: 'acc-awash' },
  { name: 'EEU Electricity', categoryId: 'utilities', min: 250, max: 700, accountId: 'acc-cbe' },
  { name: 'Bethzatha Pharmacy', categoryId: 'health', min: 150, max: 900, accountId: 'acc-awash' },
];

const DAY = 24 * 60 * 60 * 1000;

function buildTransactions(now: number): Transaction[] {
  const rand = rng(42);
  const out: Transaction[] = [];
  let n = 0;
  const id = () => `t${++n}`;

  const today = new Date(now);
  today.setHours(0, 0, 0, 0);

  // Fixed, recognizable items for the last two days (match the Stitch designs).
  const fixed: Omit<Transaction, 'id'>[] = [
    { accountId: 'acc-telebirr', direction: 'debit', amount: etb(1240), counterparty: 'Shoa Supermarket', categoryId: 'groceries', occurredAt: today.getTime() + 11.33 * 3600e3, isInternalTransfer: false, source: 'sms', reference: 'TB89412A', rawSms: 'Dear Customer, you have paid ETB 1,240.00 to Shoa Supermarket PLC on 28/11/2026 11:20:14. Your current telebirr balance is ETB 8,410.50. Ref: TB89412A.' },
    { accountId: 'acc-cbe', direction: 'debit', amount: etb(280), counterparty: 'Tomoca Coffee', categoryId: 'dining', occurredAt: today.getTime() + 9.08 * 3600e3, isInternalTransfer: false, source: 'sms', rawSms: 'Dear Customer, your Account 1****4821 has been debited with ETB 280.00 at Tomoca Coffee. Available balance ETB 24,650.00.' },
    { accountId: 'acc-cbe', direction: 'debit', amount: etb(2000), counterparty: 'CBE → telebirr', categoryId: 'internal', occurredAt: today.getTime() + 8.5 * 3600e3, isInternalTransfer: true, source: 'sms', rawSms: 'Dear Customer, ETB 2,000.00 has been transferred from 1****4821 to telebirr wallet 0912****.' },
    { accountId: 'acc-telebirr', direction: 'credit', amount: etb(2000), counterparty: 'From CBE 1****4821', categoryId: 'internal', occurredAt: today.getTime() + 8.51 * 3600e3, isInternalTransfer: true, source: 'sms', rawSms: 'You have received ETB 2,000.00 from CBE account 1****4821.' },
    { accountId: 'acc-telebirr', direction: 'debit', amount: etb(420), counterparty: 'Feres Ride', categoryId: 'transport', occurredAt: today.getTime() - DAY + 18.75 * 3600e3, isInternalTransfer: false, source: 'sms' },
    { accountId: 'acc-awash', direction: 'debit', amount: etb(500), counterparty: 'Ethio Telecom Airtime', categoryId: 'utilities', occurredAt: today.getTime() - DAY + 14.17 * 3600e3, isInternalTransfer: false, source: 'sms' },
  ];
  fixed.forEach((t) => out.push({ id: id(), ...t }));

  // Six months of history.
  for (let d = 2; d < 182; d++) {
    const dayStart = today.getTime() - d * DAY;
    const perDay = rand() < 0.6 ? 1 : 2;
    for (let i = 0; i < perDay; i++) {
      const m = MERCHANTS[Math.floor(rand() * MERCHANTS.length)];
      const birr = Math.round((m.min + rand() * (m.max - m.min)) / 10) * 10;
      out.push({
        id: id(),
        accountId: m.accountId,
        direction: 'debit',
        amount: etb(birr),
        counterparty: m.name,
        categoryId: m.categoryId,
        occurredAt: dayStart + (8 + rand() * 12) * 3600e3,
        isInternalTransfer: false,
        source: 'sms',
      });
    }
  }

  // Salary on the 25th of each month, plus an occasional transfer in.
  for (let mBack = 0; mBack < 6; mBack++) {
    const d = new Date(today);
    d.setMonth(d.getMonth() - mBack, 25);
    d.setHours(9, 0, 0, 0);
    if (d.getTime() > now) continue;
    out.push({ id: id(), accountId: 'acc-cbe', direction: 'credit', amount: etb(32000), counterparty: 'Monthly Salary', categoryId: 'salary', occurredAt: d.getTime(), isInternalTransfer: false, source: 'sms' });
  }

  return out.sort((a, b) => b.occurredAt - a.occurredAt);
}

function buildReviews(now: number): ReviewItem[] {
  return [
    { id: 'rv1', senderKey: 'dashenbank', senderLabel: 'DashenBank', body: 'Dashen: Your acct ****1902 debited Birr 850.00 for POS Kuriftu Resort. Fee 0.00.', receivedAt: now - 1.2 * DAY, suggestedAmount: etb(850) },
    { id: 'rv2', senderKey: 'boa', senderLabel: 'BOA', body: 'Abyssinia: Transfer of 1,500 ETB to Abebe K. completed. Service charge 11.50 ETB.', receivedAt: now - 2.4 * DAY, suggestedAmount: etb(1500) },
    { id: 'rv3', senderKey: 'telebirr', senderLabel: '127', body: 'ውድ ደንበኛ 350.00 ብር ለ Zemen Cafe ከፍለዋል። ቀሪ ሂሳብዎ 8,060.50 ብር ነው።', receivedAt: now - 3.1 * DAY, suggestedAmount: etb(350) },
    { id: 'rv4', senderKey: 'cbe', senderLabel: 'CBE', body: 'Dear Customer, your loan repayment request has been received. Ref FT2611ABC.', receivedAt: now - 4 * DAY },
    { id: 'rv5', senderKey: 'awashbank', senderLabel: 'AwashBank', body: 'Awash: ATM cash ETB 2,000 at Bole Medhanialem. Bal ETB 12,180.', receivedAt: now - 5 * DAY, suggestedAmount: etb(2000) },
  ];
}

export function createDemoState(now = Date.now()): AppState {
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
    senders: SENDERS,
    accounts: ACCOUNTS,
    categories: DEFAULT_CATEGORIES,
    rules: RULES,
    transactions: buildTransactions(now),
    reviews: buildReviews(now),
    budgets: BUDGETS,
    savingsGoals: [],
    processedKeys: [],
  };
}
