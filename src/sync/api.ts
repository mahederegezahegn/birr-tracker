/**
 * Backend client for the contract in docs/api/birr-tracker-api.json (v1).
 * Money is integer santim; times are epoch ms. Nothing here is called offline except the daily
 * login check, so the app keeps working with no internet during the day.
 */
import * as SecureStore from 'expo-secure-store';

import type { Transaction } from '@/data/types';

export const API_BASE_URL: string = process.env.EXPO_PUBLIC_API_URL ?? '';
export const MAX_BATCH_ITEMS = 200;
const TIMEOUT_MS = 20_000;
const TOKEN_KEY = 'bt_token';
const EMPLOYEE_KEY = 'bt_employee';
const EXPIRES_KEY = 'bt_expires_at';
const DEVICE_KEY = 'bt_device_id';
const SECURE = { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY };

export type Employee = { id: string; name: string; phone: string; active: boolean };

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly retryable: boolean,
  ) {
    super(message);
  }
}

async function request<T>(path: string, init: { method: string; body?: unknown; token?: string | null }): Promise<T> {
  if (!API_BASE_URL) throw new ApiError(0, 'NOT_CONFIGURED', 'Backend address is not set (EXPO_PUBLIC_API_URL).', false);
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(`${API_BASE_URL}${path}`, {
      method: init.method,
      signal: ctrl.signal,
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        ...(init.token ? { Authorization: `Bearer ${init.token}` } : {}),
      },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
    });
    const json = (await res.json().catch(() => null)) as { error?: { code?: string; message?: string; retryable?: boolean } } | T | null;
    if (!res.ok) {
      const err = (json as { error?: { code?: string; message?: string; retryable?: boolean } } | null)?.error;
      throw new ApiError(res.status, err?.code ?? 'SERVER_ERROR', err?.message ?? `HTTP ${res.status}`, err?.retryable ?? res.status >= 500);
    }
    return json as T;
  } catch (e) {
    if (e instanceof ApiError) throw e;
    // Network down or timed out: nothing was accepted, so every item stays Not sent.
    throw new ApiError(0, 'NETWORK', 'No connection to the server.', true);
  } finally {
    clearTimeout(timer);
  }
}

/** Stable per-install id, generated once. */
export async function deviceId(): Promise<string> {
  const existing = await SecureStore.getItemAsync(DEVICE_KEY);
  if (existing) return existing;
  const id = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
  await SecureStore.setItemAsync(DEVICE_KEY, id, SECURE);
  return id;
}

export type Session = { token: string; expiresAt: number; employee: Employee };

export async function saveSession(s: Session): Promise<void> {
  await SecureStore.setItemAsync(TOKEN_KEY, s.token, SECURE);
  await SecureStore.setItemAsync(EXPIRES_KEY, String(s.expiresAt), SECURE);
  await SecureStore.setItemAsync(EMPLOYEE_KEY, JSON.stringify(s.employee), SECURE);
}

/** The stored session, or null if it is missing or past its expiry (daily re-login needed). */
export async function loadSession(now = Date.now()): Promise<Session | null> {
  // expo-secure-store is native-only; on the web there is no stored session, so treat it as logged out.
  let token: string | null, exp: string | null, emp: string | null;
  try {
    [token, exp, emp] = await Promise.all([SecureStore.getItemAsync(TOKEN_KEY), SecureStore.getItemAsync(EXPIRES_KEY), SecureStore.getItemAsync(EMPLOYEE_KEY)]);
  } catch {
    return null;
  }
  if (!token || !exp || !emp) return null;
  const expiresAt = Number(exp);
  if (!(expiresAt > now)) return null;
  return { token, expiresAt, employee: JSON.parse(emp) as Employee };
}

export async function clearSession(): Promise<void> {
  await Promise.all([SecureStore.deleteItemAsync(TOKEN_KEY), SecureStore.deleteItemAsync(EXPIRES_KEY), SecureStore.deleteItemAsync(EMPLOYEE_KEY)]);
}

type LoginResponse = { accessToken: string; expiresAt: number; employee: Employee; serverTime: number };

/** POST /auth/login. Phone + password; the server returns a token valid until end of the day. */
export async function login(phone: string, password: string, appVersion: string): Promise<Session> {
  const res = await request<LoginResponse>('/auth/login', {
    method: 'POST',
    body: { phone, password, deviceId: await deviceId(), appVersion },
  });
  const session: Session = { token: res.accessToken, expiresAt: res.expiresAt, employee: res.employee };
  await saveSession(session);
  return session;
}

/** GET /employees/me. Confirms the employee is still active (admin manages this elsewhere). */
export async function fetchMe(token: string): Promise<{ id: string; name: string; active: boolean; serverTime: number }> {
  return request('/employees/me', { method: 'GET', token });
}

/** POST /auth/logout. Local session is cleared even if this call fails. */
export async function logout(token: string | null): Promise<void> {
  try {
    if (token) await request('/auth/logout', { method: 'POST', token, body: { deviceId: await deviceId() } });
  } finally {
    await clearSession();
  }
}

/** The payload the contract expects for one transaction. rawSms is never sent by default. */
export function toSyncItem(t: Transaction) {
  return {
    clientId: t.id,
    dedupeKey: t.dedupeKey ?? t.id,
    source: t.source,
    direction: t.direction,
    amount: t.amount,
    fee: t.fee ?? 0,
    counterparty: t.counterparty,
    categoryId: t.categoryId,
    accountId: t.accountId,
    occurredAt: t.occurredAt,
    reference: t.reference,
    note: t.note,
    isInternalTransfer: t.isInternalTransfer,
  };
}

export type SyncResponse = {
  batchId: string;
  serverTime: number;
  accepted: { clientId: string; serverId: string }[];
  duplicates: { clientId: string; serverId: string }[];
  rejected: { clientId: string; code: string; message: string; retryable: boolean }[];
};

/** POST /sync/transactions for one batch (at most MAX_BATCH_ITEMS). */
export async function postBatch(token: string, items: Transaction[], batchId: string): Promise<SyncResponse> {
  return request<SyncResponse>('/sync/transactions', {
    method: 'POST',
    token,
    body: {
      batchId,
      deviceId: await deviceId(),
      sentAt: Date.now(),
      includeRawSms: false,
      items: items.map(toSyncItem),
    },
  });
}
