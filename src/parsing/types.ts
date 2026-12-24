import type { BankKey, Direction, Santim } from '@/data/types';

export type TxKind = 'purchase' | 'transfer_out' | 'transfer_in' | 'airtime' | 'withdrawal' | 'deposit' | 'salary' | 'fee';

export type ParsedTransaction = {
  ok: true;
  bank: BankKey;
  kind: TxKind;
  direction: Direction;
  amount: Santim;
  fee?: Santim;
  balanceAfter?: Santim;
  counterparty?: string;
  reference?: string;
  /** e.g. "1****4821" as written in the SMS. */
  accountMasked?: string;
  /** "high" when direction, amount and the bank were all recognized. */
  confidence: 'high' | 'low';
};

export type ParseFailure = {
  ok: false;
  bank: BankKey;
  /** "ignore": OTPs, promos, notices — dropped silently. "review": looks financial but unclear. */
  reason: 'ignore' | 'review';
  amountGuess?: Santim;
};

export type ParseResult = ParsedTransaction | ParseFailure;
