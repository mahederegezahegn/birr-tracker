/**
 * Encrypted SQLite (SQLCipher) on the phone.
 *
 * The 256-bit key is random, generated once, and kept in SecureStore (Android Keystore).
 * It is deliberately NOT behind biometrics: the background SMS task and the widget must be
 * able to open the DB while the app is locked. Biometrics/PIN protect the UI (see PLAN.md §6).
 */
import * as Crypto from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import * as SQLite from 'expo-sqlite';

import { MIGRATIONS } from './schema';

const KEY_NAME = 'birr_db_key_v1';
const DB_NAME = 'birr-tracker.db';
const DB_FILE_KEY = 'birr_db_file_v1';

let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;
let keyPromise: Promise<string> | null = null;
let encrypted = false;
let resetReason: string | null = null;

/** One key per install. Memoized so two callers can never create two different keys. */
function getOrCreateKey(): Promise<string> {
  keyPromise ??= (async () => {
    const existing = await SecureStore.getItemAsync(KEY_NAME);
    console.log(`[db] key ${existing ? 'found in SecureStore' : 'missing, creating a new one'}`);
    if (existing) return existing;
    const bytes = Crypto.getRandomBytes(32);
    const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    await SecureStore.setItemAsync(KEY_NAME, hex, { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY });
    return hex;
  })().catch((e) => {
    keyPromise = null;
    throw e;
  });
  return keyPromise;
}

const isNotADatabase = (e: unknown) => /not a database|SQLITE_NOTADB|code 26/i.test(String((e as Error)?.message ?? e));

/** Prefixes errors with the startup step, so a report from the phone says where it failed. */
async function step<T>(name: string, run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (e) {
    const err = new Error(`[${name}] ${String((e as Error)?.message ?? e)}`);
    (err as Error & { cause?: unknown }).cause = e;
    throw err;
  }
}

async function openKeyed(name: string, key: string): Promise<SQLite.SQLiteDatabase> {
  // A NEW native connection every time: expo-sqlite otherwise reuses the connection that is
  // still open from before a JS reload, and SQLCipher rejects a second `PRAGMA key` on it
  // with "file is not a database".
  const db = await step('open', () => SQLite.openDatabaseAsync(name, { useNewConnection: true }));
  try {
    await step('key', () => db.execAsync(`PRAGMA key = "x'${key}'";`)); // must be the first statement
    // Touch the file now so a wrong key fails here, not in the middle of a query.
    await step('read', () => db.getFirstAsync('SELECT count(*) AS n FROM sqlite_master;'));
    return db;
  } catch (e) {
    await db.closeAsync().catch(() => {});
    throw e;
  }
}

/** Current DB file name. It only changes when an unreadable file has to be replaced. */
async function currentDbName(): Promise<string> {
  return (await SecureStore.getItemAsync(DB_FILE_KEY)) ?? DB_NAME;
}

async function open(): Promise<SQLite.SQLiteDatabase> {
  const key = await step('secure-store', getOrCreateKey);
  let name = await currentDbName();
  console.log(`[db] opening ${name}`);
  let db: SQLite.SQLiteDatabase;
  try {
    db = await openKeyed(name, key);
  } catch (e) {
    if (!isNotADatabase(e)) throw e;
    // The file can't be decrypted with this phone's key. Its contents are unreadable for good,
    // so start clean; transactions are re-imported from the SMS inbox (the source of truth).
    console.warn('[db] unreadable database, starting a new one', e);
    resetReason = String((e as Error)?.message ?? e);
    // Deleting fails while an old native connection (from before a JS reload) still holds the
    // file, so switch to a NEW file name instead and try to clean up the old one.
    const old = name;
    name = `birr-tracker-${Date.now().toString(36)}.db`;
    await SecureStore.setItemAsync(DB_FILE_KEY, name);
    SQLite.deleteDatabaseAsync(old).catch(() => {}); // best effort; retried on a later launch
    db = await openKeyed(name, key);
  }

  const cipher = await step('cipher', () => db.getFirstAsync<{ cipher_version: string }>('PRAGMA cipher_version;'));
  encrypted = !!cipher?.cipher_version;
  if (!encrypted) console.warn('[db] SQLCipher is not active: the database is NOT encrypted. Check the expo-sqlite plugin config.');
  await step('pragmas', () => db.execAsync('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;'));
  await step('migrate', () => migrate(db));
  console.log(`[db] ready: ${name}, encrypted=${encrypted}`);
  return db;
}

let txChain: Promise<unknown> = Promise.resolve();

/**
 * Runs `task` in a transaction on THIS (keyed) connection, one transaction at a time.
 *
 * Do not use expo-sqlite's `withExclusiveTransactionAsync`: it opens a second native
 * connection that never receives `PRAGMA key`, so SQLCipher fails with "file is not a database".
 */
export function inTransaction<T>(db: SQLite.SQLiteDatabase, task: () => Promise<T>): Promise<T> {
  const run = txChain.then(async () => {
    await db.execAsync('BEGIN IMMEDIATE;');
    try {
      const result = await task();
      await db.execAsync('COMMIT;');
      return result;
    } catch (e) {
      await db.execAsync('ROLLBACK;').catch(() => {});
      throw e;
    }
  });
  txChain = run.catch(() => {});
  return run;
}

async function migrate(db: SQLite.SQLiteDatabase) {
  const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version;');
  let version = row?.user_version ?? 0;
  for (const m of MIGRATIONS) {
    if (m.version <= version) continue;
    await inTransaction(db, async () => {
      await db.execAsync(m.sql);
      await db.execAsync(`PRAGMA user_version = ${m.version};`);
    });
    version = m.version;
  }
}

export function getDb(): Promise<SQLite.SQLiteDatabase> {
  dbPromise ??= open().catch((e) => {
    dbPromise = null; // allow a retry
    throw e;
  });
  return dbPromise;
}

export const isDbEncrypted = () => encrypted;

/** Set when an unreadable database had to be recreated during this launch. */
export const getDbResetReason = () => resetReason;
