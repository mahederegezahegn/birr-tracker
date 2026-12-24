/**
 * Import pipeline: raw SMS → transactions / review items, with dedupe, accounts,
 * categories (rules) and own-account transfer detection.
 *
 * `planImport` is pure (state in, changes out) so it can be unit-tested and used both by the
 * foreground reconcile scan and by the background headless task.
 */
import { findRule } from '@/data/rules';
import type { Account, AppState, BankKey, Direction, ReviewItem, Transaction } from '@/data/types';
import { BANK_LIST, OTHER_BANK } from '@/parsing/banks';
import { bankLabel, parseSms } from '@/parsing/parse';
import { identifySender, normalizeSender } from '@/parsing/senders';
import type { ParsedTransaction, TxKind } from '@/parsing/types';

export type RawMessage = { address: string; body: string; timestamp: number };

export type ImportPlan = {
  transactions: Transaction[];
  reviews: ReviewItem[];
  accounts: Account[]; // new or updated (balance)
  /** Existing transactions that must be re-flagged as internal transfers. */
  internalIds: string[];
  processedKeys: string[];
  /** Newest timestamp seen per sender key. */
  scannedUpTo: Record<string, number>;
  stats: { imported: number; review: number; ignored: number; duplicates: number };
};

const TRANSFER_WINDOW_MS = 15 * 60 * 1000;

/** Small fast string hash (cyrb53); only used to tell SMS bodies apart. */
export function hashText(text: string): string {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const ch = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}

export function dedupeKeyFor(senderKey: string, msg: RawMessage, reference?: string) {
  return reference ? `${senderKey}|ref|${reference}` : `${senderKey}|${Math.floor(msg.timestamp / 60000)}|${hashText(msg.body)}`;
}

/**
 * How far apart two copies of one SMS can be stamped. The live receiver uses the SMS-centre time
 * (when the bank sent it); the inbox scan uses the time the phone received it. Delivery delays
 * mean those differ by seconds to minutes, which can cross a minute boundary.
 */
export const DEDUPE_WINDOW_MIN = 10;

/**
 * True when this message was already processed. Keys with a bank reference are exact. Keys without
 * one embed the minute, so the same sender + body within ±DEDUPE_WINDOW_MIN minutes counts as the
 * same SMS (the stored key format is unchanged, so already-saved keys keep working).
 */
export function isDuplicate(processed: Set<string>, senderKey: string, msg: RawMessage, reference?: string): boolean {
  if (reference) return processed.has(dedupeKeyFor(senderKey, msg, reference));
  const minute = Math.floor(msg.timestamp / 60000);
  const hash = hashText(msg.body);
  for (let d = -DEDUPE_WINDOW_MIN; d <= DEDUPE_WINDOW_MIN; d++) {
    if (processed.has(`${senderKey}|${minute + d}|${hash}`)) return true;
  }
  return false;
}

const DEFAULT_CATEGORY: Record<TxKind, string> = {
  purchase: 'other',
  transfer_out: 'transfers',
  transfer_in: 'transfer-in',
  airtime: 'utilities',
  withdrawal: 'other',
  deposit: 'transfer-in',
  salary: 'salary',
  fee: 'fees',
};

function last4(masked?: string) {
  const digits = masked?.replace(/\D/g, '') ?? '';
  return digits.length >= 2 ? digits.slice(-4) : '';
}

function accountFor(bank: BankKey, parsed: ParsedTransaction, accounts: Map<string, Account>): Account {
  // telebirr is one wallet per phone; banks can have several accounts.
  const tail = bank === 'telebirr' ? 'wallet' : last4(parsed.accountMasked) || 'main';
  const id = `${bank}:${tail}`;
  const existing = accounts.get(id);
  if (existing) return existing;
  const created: Account = {
    id,
    bank,
    label: bankLabel(bank),
    masked: tail === 'wallet' || tail === 'main' ? '' : `···· ${tail}`,
    balance: 0,
    balanceAt: 0,
  };
  accounts.set(id, created);
  return created;
}

function categorize(state: AppState, counterparty: string, kind: TxKind, direction: Direction): string {
  const rule = findRule(state.rules, state.categories, counterparty, direction);
  return rule?.categoryId ?? DEFAULT_CATEGORY[kind];
}

const GENERIC_NAMES = new Set(['airtime', 'atm withdrawal', 'salary', 'refund', 'reversal', 'cash expense']);
const LABELS = new Set([...BANK_LIST.map(([, b]) => b.label.toLowerCase()), OTHER_BANK.label.toLowerCase()]);

/**
 * True for payee names the app made up because the SMS named nobody ("CBE transfer",
 * "telebirr payment", "ATM withdrawal"): never worth a rule or a bill.
 */
export function isFallbackName(name: string): boolean {
  const lower = name.trim().toLowerCase();
  if (GENERIC_NAMES.has(lower)) return true;
  const m = lower.match(/^(.+) (payment|transfer|deposit|fee)$/);
  return !!m && LABELS.has(m[1]);
}

function fallbackName(bank: BankKey, kind: TxKind) {
  const label = bankLabel(bank);
  return {
    purchase: `${label} payment`,
    transfer_out: `${label} transfer`,
    transfer_in: `${label} deposit`,
    airtime: 'Airtime',
    withdrawal: 'ATM withdrawal',
    deposit: `${label} deposit`,
    salary: 'Salary',
    fee: `${label} fee`,
  }[kind];
}

export function planImport(state: AppState, messages: RawMessage[], newId: (prefix: string) => string): ImportPlan {
  const processed = new Set(state.processedKeys);
  const accounts = new Map(state.accounts.map((a) => [a.id, a]));
  const touchedAccounts = new Set<string>();
  const plan: ImportPlan = {
    transactions: [],
    reviews: [],
    accounts: [],
    internalIds: [],
    processedKeys: [],
    scannedUpTo: {},
    stats: { imported: 0, review: 0, ignored: 0, duplicates: 0 },
  };

  const sorted = [...messages].sort((a, b) => a.timestamp - b.timestamp);
  for (const msg of sorted) {
    const senderKey = normalizeSender(msg.address);
    plan.scannedUpTo[senderKey] = Math.max(plan.scannedUpTo[senderKey] ?? 0, msg.timestamp);
    const parsed = parseSms(msg.address, msg.body);
    const reference = parsed.ok ? parsed.reference : undefined;
    const key = dedupeKeyFor(senderKey, msg, reference);
    if (isDuplicate(processed, senderKey, msg, reference)) {
      plan.stats.duplicates++;
      continue;
    }
    processed.add(key);
    plan.processedKeys.push(key);

    if (!parsed.ok) {
      if (parsed.reason === 'ignore') {
        plan.stats.ignored++;
        continue;
      }
      plan.reviews.push({
        id: newId('rv'),
        senderKey,
        senderLabel: msg.address,
        body: msg.body,
        receivedAt: msg.timestamp,
        suggestedAmount: parsed.amountGuess,
        dedupeKey: key,
      });
      plan.stats.review++;
      continue;
    }

    const bank = parsed.bank !== 'other' ? parsed.bank : identifySender(msg.address, msg.body).bank;
    const account = accountFor(bank, parsed, accounts);
    if (parsed.balanceAfter != null && msg.timestamp >= account.balanceAt) {
      const updated = { ...account, balance: parsed.balanceAfter, balanceAt: msg.timestamp };
      accounts.set(account.id, updated);
      touchedAccounts.add(account.id);
    } else if (!state.accounts.some((a) => a.id === account.id)) {
      touchedAccounts.add(account.id);
    }

    const counterparty = parsed.counterparty ?? fallbackName(bank, parsed.kind);
    plan.transactions.push({
      id: newId('tx'),
      accountId: account.id,
      direction: parsed.direction,
      amount: parsed.amount,
      fee: parsed.fee,
      counterparty,
      categoryId: categorize(state, counterparty, parsed.kind, parsed.direction),
      occurredAt: msg.timestamp,
      rawSms: msg.body,
      reference: parsed.reference,
      isInternalTransfer: false,
      source: 'sms',
      dedupeKey: key,
    });
    plan.stats.imported++;
  }

  markOwnTransfers(state.transactions, plan);
  plan.accounts = [...touchedAccounts].map((id) => accounts.get(id)!);
  return plan;
}

/**
 * A debit from one of the user's accounts and a credit of the same amount into another
 * of their accounts within 15 minutes is a move of their own money, not spending.
 */
function markOwnTransfers(allExisting: Transaction[], plan: ImportPlan) {
  if (plan.transactions.length === 0) return;
  const times = plan.transactions.map((t) => t.occurredAt);
  const from = Math.min(...times) - TRANSFER_WINDOW_MS;
  const to = Math.max(...times) + TRANSFER_WINDOW_MS;
  // Only existing transactions close in time can pair with new ones.
  const existing = allExisting.filter((t) => t.source === 'sms' && !t.isInternalTransfer && t.occurredAt >= from && t.occurredAt <= to);
  const pool = [...plan.transactions, ...existing];
  const used = new Set<string>();
  for (const debit of plan.transactions.concat(existing)) {
    if (debit.direction !== 'debit' || debit.isInternalTransfer || used.has(debit.id) || !debit.accountId) continue;
    const credit = pool.find(
      (c) =>
        c.direction === 'credit' &&
        !used.has(c.id) &&
        c.accountId &&
        c.accountId !== debit.accountId &&
        c.amount === debit.amount &&
        Math.abs(c.occurredAt - debit.occurredAt) <= TRANSFER_WINDOW_MS
    );
    if (!credit) continue;
    // Only act when at least one side is new in this import.
    const isNew = (t: Transaction) => plan.transactions.includes(t);
    if (!isNew(debit) && !isNew(credit)) continue;
    used.add(debit.id);
    used.add(credit.id);
    for (const t of [debit, credit]) {
      if (isNew(t)) {
        t.isInternalTransfer = true;
        t.categoryId = 'internal';
      } else {
        plan.internalIds.push(t.id);
      }
    }
  }
}
