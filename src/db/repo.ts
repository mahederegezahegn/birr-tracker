/**
 * Maps AppState to SQLite. The store is immutable, so `persistDiff` finds what changed by
 * comparing object references between the previous and next state and writes only that.
 */
import type { SQLiteDatabase } from 'expo-sqlite';

import type { Account, AppState, Budget, Category, ReviewItem, Rule, Sender, Transaction } from '@/data/types';

import { getDb, inTransaction } from './client';

type Row = Record<string, string | number | null>;

const b = (v: boolean) => (v ? 1 : 0);
const opt = <T>(v: T | undefined | null) => (v === undefined ? null : v);

const senderRow = (s: Sender): Row => ({ key: s.key, address: s.address, bank: s.bank, name: s.name, count: s.count, last_body: s.lastBody, enabled: b(s.enabled), last_scanned_at: opt(s.lastScannedAt) });
const accountRow = (a: Account): Row => ({ id: a.id, bank: a.bank, label: a.label, masked: a.masked, balance: a.balance, balance_at: a.balanceAt });
const categoryRow = (c: Category): Row => ({ id: c.id, name_en: c.nameEn, name_am: c.nameAm, icon: c.icon, color: c.color, kind: c.kind });
const ruleRow = (r: Rule): Row => ({ id: r.id, field: r.field, contains: r.contains, category_id: r.categoryId });
const txRow = (t: Transaction): Row => ({
  id: t.id,
  account_id: t.accountId,
  direction: t.direction,
  amount: t.amount,
  fee: opt(t.fee),
  counterparty: t.counterparty,
  category_id: t.categoryId,
  occurred_at: t.occurredAt,
  raw_sms: opt(t.rawSms),
  reference: opt(t.reference),
  note: opt(t.note),
  is_internal: b(t.isInternalTransfer),
  source: t.source,
  dedupe_key: opt(t.dedupeKey),
  synced_at: opt(t.syncedAt),
});
const reviewRow = (r: ReviewItem): Row => ({ id: r.id, sender_key: r.senderKey, sender_label: r.senderLabel, body: r.body, received_at: r.receivedAt, suggested_amount: opt(r.suggestedAmount), dedupe_key: opt(r.dedupeKey) });
const budgetRow = (x: Budget): Row => ({ id: x.id, category_id: x.categoryId, limit_amount: x.limit });

type Table<T> = { table: string; pk: string; pick: (s: AppState) => T[]; id: (x: T) => string; row: (x: T) => Row };

const TABLES: Table<any>[] = [
  { table: 'senders', pk: 'key', pick: (s) => s.senders, id: (x: Sender) => x.key, row: senderRow },
  { table: 'accounts', pk: 'id', pick: (s) => s.accounts, id: (x: Account) => x.id, row: accountRow },
  { table: 'categories', pk: 'id', pick: (s) => s.categories, id: (x: Category) => x.id, row: categoryRow },
  { table: 'rules', pk: 'id', pick: (s) => s.rules, id: (x: Rule) => x.id, row: ruleRow },
  { table: 'transactions', pk: 'id', pick: (s) => s.transactions, id: (x: Transaction) => x.id, row: txRow },
  { table: 'reviews', pk: 'id', pick: (s) => s.reviews, id: (x: ReviewItem) => x.id, row: reviewRow },
  { table: 'budgets', pk: 'id', pick: (s) => s.budgets, id: (x: Budget) => x.id, row: budgetRow },
];

async function upsert(db: SQLiteDatabase, table: string, row: Row) {
  const cols = Object.keys(row);
  await db.runAsync(`INSERT OR REPLACE INTO ${table} (${cols.join(',')}) VALUES (${cols.map(() => '?').join(',')})`, cols.map((c) => row[c]));
}

/** Writes everything that differs between two states, in one transaction. */
export async function persistDiff(prev: AppState, next: AppState) {
  const db = await getDb();
  await inTransaction(db, async () => {
    const conn = db;
    for (const t of TABLES) {
      const before = t.pick(prev);
      const after = t.pick(next);
      if (before === after) continue;
      const prevById = new Map(before.map((x) => [t.id(x), x]));
      const nextIds = new Set<string>();
      for (const item of after) {
        const id = t.id(item);
        nextIds.add(id);
        if (prevById.get(id) !== item) await upsert(conn, t.table, t.row(item));
      }
      for (const id of prevById.keys()) {
        if (!nextIds.has(id)) await conn.runAsync(`DELETE FROM ${t.table} WHERE ${t.pk} = ?`, [id]);
      }
    }
    if (prev.processedKeys !== next.processedKeys) {
      const known = new Set(prev.processedKeys);
      for (const k of next.processedKeys) if (!known.has(k)) await conn.runAsync('INSERT OR IGNORE INTO processed_sms (dedupe_key) VALUES (?)', [k]);
    }
    if (prev.settings !== next.settings) await upsert(conn, 'kv', { key: 'settings', value: JSON.stringify(next.settings) });
    if (prev.demoPin !== next.demoPin) await upsert(conn, 'kv', { key: 'pin', value: JSON.stringify(next.demoPin) });
    if (prev.savingsGoals !== next.savingsGoals) await upsert(conn, 'kv', { key: 'savings', value: JSON.stringify(next.savingsGoals) });
  });
}

export async function wipeDb() {
  const db = await getDb();
  await inTransaction(db, async () => {
    for (const t of [...TABLES.map((x) => x.table), 'kv', 'processed_sms']) await db.execAsync(`DELETE FROM ${t};`);
  });
}

/** Loads the whole state; returns null on a fresh install (empty DB). */
export async function loadState(base: AppState): Promise<AppState | null> {
  const db = await getDb();
  const settingsRow = await db.getFirstAsync<{ value: string }>("SELECT value FROM kv WHERE key = 'settings'");
  if (!settingsRow) return null;
  const pinRow = await db.getFirstAsync<{ value: string }>("SELECT value FROM kv WHERE key = 'pin'");
  const savingsRow = await db.getFirstAsync<{ value: string }>("SELECT value FROM kv WHERE key = 'savings'");

  const [senders, accounts, categories, rules, txs, reviews, budgets, processed] = await Promise.all([
    db.getAllAsync<any>('SELECT * FROM senders'),
    db.getAllAsync<any>('SELECT * FROM accounts'),
    db.getAllAsync<any>('SELECT * FROM categories'),
    db.getAllAsync<any>('SELECT * FROM rules'),
    db.getAllAsync<any>('SELECT * FROM transactions ORDER BY occurred_at DESC'),
    db.getAllAsync<any>('SELECT * FROM reviews ORDER BY received_at DESC'),
    db.getAllAsync<any>('SELECT * FROM budgets'),
    db.getAllAsync<{ dedupe_key: string }>('SELECT dedupe_key FROM processed_sms'),
  ]);

  const nn = <T>(v: T | null): T | undefined => (v === null ? undefined : v);
  return {
    settings: { ...base.settings, ...JSON.parse(settingsRow.value) },
    demoPin: pinRow ? JSON.parse(pinRow.value) : null,
    savingsGoals: savingsRow ? JSON.parse(savingsRow.value) : [],
    senders: senders.map((r) => ({ key: r.key, address: r.address, bank: r.bank, name: r.name, count: r.count, lastBody: r.last_body, enabled: !!r.enabled, lastScannedAt: nn(r.last_scanned_at) })),
    accounts: accounts.map((r) => ({ id: r.id, bank: r.bank, label: r.label, masked: r.masked, balance: r.balance, balanceAt: r.balance_at })),
    categories: categories.length ? categories.map((r) => ({ id: r.id, nameEn: r.name_en, nameAm: r.name_am, icon: r.icon, color: r.color, kind: r.kind })) : base.categories,
    rules: rules.map((r) => ({ id: r.id, field: r.field, contains: r.contains, categoryId: r.category_id })),
    transactions: txs.map((r) => ({
      id: r.id,
      accountId: r.account_id,
      direction: r.direction,
      amount: r.amount,
      fee: nn(r.fee),
      counterparty: r.counterparty,
      categoryId: r.category_id,
      occurredAt: r.occurred_at,
      rawSms: nn(r.raw_sms),
      reference: nn(r.reference),
      note: nn(r.note),
      isInternalTransfer: !!r.is_internal,
      source: r.source,
      dedupeKey: nn(r.dedupe_key),
      syncedAt: nn(r.synced_at),
    })),
    reviews: reviews.map((r) => ({ id: r.id, senderKey: r.sender_key, senderLabel: r.sender_label, body: r.body, receivedAt: r.received_at, suggestedAmount: nn(r.suggested_amount), dedupeKey: nn(r.dedupe_key) })),
    budgets: budgets.map((r) => ({ id: r.id, categoryId: r.category_id, limit: r.limit_amount })),
    processedKeys: processed.map((r) => r.dedupe_key),
  };
}
