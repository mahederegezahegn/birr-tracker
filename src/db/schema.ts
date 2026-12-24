/** Append-only list of migrations; never edit a shipped one, add a new version instead. */
export const MIGRATIONS: { version: number; sql: string }[] = [
  {
    version: 1,
    sql: `
      CREATE TABLE kv (key TEXT PRIMARY KEY NOT NULL, value TEXT NOT NULL);
      CREATE TABLE senders (
        key TEXT PRIMARY KEY NOT NULL, address TEXT NOT NULL, bank TEXT NOT NULL, name TEXT NOT NULL,
        count INTEGER NOT NULL DEFAULT 0, last_body TEXT NOT NULL DEFAULT '', enabled INTEGER NOT NULL DEFAULT 1,
        last_scanned_at INTEGER
      );
      CREATE TABLE accounts (
        id TEXT PRIMARY KEY NOT NULL, bank TEXT NOT NULL, label TEXT NOT NULL, masked TEXT NOT NULL,
        balance INTEGER NOT NULL DEFAULT 0, balance_at INTEGER NOT NULL DEFAULT 0
      );
      CREATE TABLE categories (
        id TEXT PRIMARY KEY NOT NULL, name_en TEXT NOT NULL, name_am TEXT NOT NULL, icon TEXT NOT NULL,
        color TEXT NOT NULL, kind TEXT NOT NULL
      );
      CREATE TABLE rules (id TEXT PRIMARY KEY NOT NULL, field TEXT NOT NULL, contains TEXT NOT NULL, category_id TEXT NOT NULL);
      CREATE TABLE transactions (
        id TEXT PRIMARY KEY NOT NULL, account_id TEXT, direction TEXT NOT NULL, amount INTEGER NOT NULL, fee INTEGER,
        counterparty TEXT NOT NULL, category_id TEXT NOT NULL, occurred_at INTEGER NOT NULL, raw_sms TEXT,
        reference TEXT, note TEXT, is_internal INTEGER NOT NULL DEFAULT 0, source TEXT NOT NULL, dedupe_key TEXT UNIQUE
      );
      CREATE INDEX tx_occurred ON transactions (occurred_at);
      CREATE INDEX tx_category ON transactions (category_id, occurred_at);
      CREATE TABLE reviews (
        id TEXT PRIMARY KEY NOT NULL, sender_key TEXT NOT NULL, sender_label TEXT NOT NULL, body TEXT NOT NULL,
        received_at INTEGER NOT NULL, suggested_amount INTEGER, dedupe_key TEXT UNIQUE
      );
      CREATE TABLE budgets (id TEXT PRIMARY KEY NOT NULL, category_id TEXT, limit_amount INTEGER NOT NULL);
      CREATE TABLE processed_sms (dedupe_key TEXT PRIMARY KEY NOT NULL);
    `,
  },
  {
    version: 2,
    sql: `
      ALTER TABLE transactions ADD COLUMN synced_at INTEGER;
      CREATE INDEX tx_synced ON transactions (synced_at);
    `,
  },
];
