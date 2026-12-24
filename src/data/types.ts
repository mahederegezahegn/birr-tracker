/** Money is always integer santim (1 ETB = 100 santim). Never use floats for amounts. */
export type Santim = number;

export type BankKey = 'cbe' | 'telebirr' | 'awash' | 'dashen' | 'boa' | 'mpesa' | 'coop' | 'hibret' | 'wegagen' | 'nib' | 'zemen' | 'amhara' | 'abay' | 'enat' | 'oromia' | 'siinqee' | 'bunna' | 'berhan' | 'addis' | 'global' | 'lion' | 'tsehay' | 'gadaa' | 'hijra' | 'zamzam' | 'ahadu' | 'gohbetoch' | 'sidama' | 'shabelle' | 'rammis' | 'tsedey' | 'kacha' | 'ebirr' | 'hellocash' | 'starpay' | 'other'; // registry: src/parsing/banks.ts

export type Sender = {
  key: string; // normalized sender id, e.g. "cbe", "127"
  address: string; // as shown on the phone, e.g. "CBE"
  bank: BankKey;
  name: string; // "Commercial Bank (CBE)"
  count: number; // SMS found in inbox
  lastBody: string;
  enabled: boolean;
  /** Newest SMS timestamp already imported from this sender (reconcile starts here). */
  lastScannedAt?: number;
};

export type Account = {
  id: string;
  bank: BankKey;
  label: string; // "CBE", "telebirr"
  masked: string; // "···· 4821"
  balance: Santim;
  balanceAt: number;
};

export type CategoryKind = 'expense' | 'income';

export type Category = {
  id: string;
  nameEn: string;
  nameAm: string;
  icon: string; // MaterialCommunityIcons name
  color: string;
  kind: CategoryKind;
};

export type Rule = {
  id: string;
  field: 'counterparty';
  contains: string;
  categoryId: string;
};

export type Direction = 'debit' | 'credit';

export type Transaction = {
  id: string;
  accountId: string | null; // null = cash
  direction: Direction;
  amount: Santim;
  /** Bank/wallet fees charged on top (service charge + VAT…). Counted as spending. */
  fee?: Santim;
  counterparty: string;
  categoryId: string;
  occurredAt: number;
  rawSms?: string;
  reference?: string;
  note?: string;
  isInternalTransfer: boolean;
  source: 'sms' | 'manual';
  /** Identifies the source SMS so re-scans never import it twice. */
  dedupeKey?: string;
  /** When the backend accepted this transaction (epoch ms). Unset = Not sent. */
  syncedAt?: number;
};

export type ReviewItem = {
  id: string;
  senderKey: string;
  senderLabel: string;
  body: string;
  receivedAt: number;
  suggestedAmount?: Santim;
  dedupeKey?: string;
};

export type Budget = {
  id: string;
  categoryId: string | null; // null = overall monthly budget
  limit: Santim;
};

export type Language = 'en' | 'am';
export type ThemePreference = 'system' | 'light' | 'dark' | 'amoled';
/** Accent colour family; 'forest' is the original brand green. */
export type AccentKey = 'forest' | 'ocean' | 'sunset' | 'grape' | 'gold' | 'rose';
export type LockTimeout = 0 | 30 | 60 | 300;

export type Settings = {
  language: Language;
  theme: ThemePreference;
  lockTimeoutSec: LockTimeout;
  biometrics: boolean;
  hideBalances: boolean; // eye toggle on Home
  /**
   * Mask amounts on the home-screen widget. Replaces the old `hideWidgetAmounts`, which defaulted
   * to on and made the widget show only "•••"; a stale saved value of that old key is ignored.
   */
  hideWidgetSpending: boolean;
  /** A goal the user typed for one day (YYYY-MM-DD local); other days use the automatic goal. */
  dailyGoal: { day: string; amount: Santim } | null;
  /** Morning notification with today's goal (or a reminder to set one). */
  morningReminder: boolean;
  /** Local hour (0-23) for the morning notification. */
  reminderHour: number;
  /** Accent colour chosen in the theme picker. */
  accent: AccentKey;
  /** Daily goal spreads what is left over the calendar month, or until the next payday. */
  goalPeriod: 'month' | 'payday';
  /** Day of the month salary usually arrives (1-31), detected or set by the user; null = unknown. */
  payday: number | null;
  /** Notify when a category budget passes 80% / 100%. */
  budgetAlerts: boolean;
  /** Evening notification summarising today's spending. */
  eveningSummary: boolean;
  /** Local hour (0-23) for the evening summary. */
  eveningHour: number;
  /** Weekly report notification (Sunday evening). */
  weeklyReport: boolean;
  /** One-time tips the user has already seen (e.g. 'activitySwipe'). */
  tipsSeen: string[];
  /** When the user last opened Activity: SMS transactions/reviews newer than this show as a badge. */
  smsSeenAt: number;
  /** Waiter shift. Missing or startedAt null = off duty. */
  shift?: { startedAt: number | null; lastCheckOutAt: number | null };
  onboarded: boolean;
};

export type SavingsGoal = {
  id: string;
  name: string;
  /** Optional emoji or icon name shown on the card. */
  icon?: string;
  target: Santim;
  saved: Santim;
  /** Target date (ms, local), or null for no deadline. */
  deadline: number | null;
  createdAt: number;
};

export type AppState = {
  settings: Settings;
  /**
   * Demo only, so the PIN flow can be tried on web (saved with the demo state in localStorage).
   * Phase 5 stores scrypt(PIN) in SecureStore and never keeps the PIN itself.
   */
  demoPin: string | null;
  senders: Sender[];
  accounts: Account[];
  categories: Category[];
  rules: Rule[];
  transactions: Transaction[];
  reviews: ReviewItem[];
  budgets: Budget[];
  /** Savings goals ("Save ETB 20,000 for a phone by June"). */
  savingsGoals: SavingsGoal[];
  /** Dedupe keys of every SMS already handled (imported, sent to review, or ignored). */
  processedKeys: string[];
};
