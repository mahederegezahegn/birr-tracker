import type { BankKey } from '@/data/types';

import { BANKS, bankFromBody, bankFromSenderKey } from './banks';

/** Same rule as SenderStore.normalize in Kotlin: lowercase alphanumerics; phone numbers keep the last 9 digits. */
export function normalizeSender(address: string): string {
  const cleaned = address.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
  return cleaned.length >= 9 && /^\d+$/.test(cleaned) ? cleaned.slice(-9) : cleaned;
}

/** Same rule as SmsReceiver.isPhoneNumber in Kotlin: 9+ digits and no letters. */
export function isPhoneNumber(address: string): boolean {
  return address.replace(/\D/g, '').length >= 9 && !/\p{L}/u.test(address);
}

/** True when the sender id itself is a recognised bank/wallet: the only senders trusted automatically. */
export function isTrustedBankSender(address: string): boolean {
  return bankFromSenderKey(normalizeSender(address)) != null;
}

export type SenderIdentity = {
  bank: BankKey;
  name: string;
  /** 'sender': the id is a known bank (trusted). 'body': only the text names a bank (unverified: anyone can write it). */
  via: 'sender' | 'body' | 'none';
};

/**
 * Bank for a sender id. When the id is unknown and `body` is given, the bank named in the message
 * is used as a LABEL (via 'body'), never as proof: such senders must be confirmed by the user.
 * Never for personal phone numbers: anyone can text "Thanks for banking with CBE".
 */
export function identifySender(address: string, body?: string): SenderIdentity {
  const fromId = bankFromSenderKey(normalizeSender(address));
  if (fromId) return { bank: fromId, name: BANKS[fromId].name, via: 'sender' };
  const fromBody = body && !isPhoneNumber(address) ? bankFromBody(body) : null;
  return fromBody ? { bank: fromBody, name: BANKS[fromBody].name, via: 'body' } : { bank: 'other', name: address, via: 'none' };
}

// "ETB1,250" has no word boundary between B and 1, so only the left edge is checked.
const CURRENCY = /\b(ETB|Birr|Br)(?![A-Za-z])|ብር/i;
const MOVEMENT = /(debit|credit|balance|account|acct|a\/c|transfer|paid|payment|purchase|received|withdraw|deposit|ቀሪ ሂሳብ|ተቀንሷል|ገቢ|ተላልፏል|ወጪ)/i;

/** Senders worth suggesting in onboarding: known banks (by sender or by the bank named in the text), then anything that talks money. */
export function looksLikeBankSender(address: string, sampleBody: string): boolean {
  if (bankFromSenderKey(normalizeSender(address))) return true;
  if (!CURRENCY.test(sampleBody)) return false;
  return identifySender(address, sampleBody).bank !== 'other' || MOVEMENT.test(sampleBody);
}
