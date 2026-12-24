/**
 * Bank registry + bank-agnostic phrasings.
 * ⚠️ All samples are SYNTHETIC (fake names, numbers and references), written in the common styles of
 * Ethiopian bank SMS. Replace with real masked samples in fixtures.ts as they arrive.
 */
import type { BankKey } from '@/data/types';

import { bankFromBody, BANKS } from '../banks';
import { bankLabel, parseSms } from '../parse';
import { identifySender, isTrustedBankSender, looksLikeBankSender } from '../senders';

const birr = (v: number) => Math.round(v * 100);

describe('identifySender (registry)', () => {
  it.each<[string, BankKey]>([
    ['CBE', 'cbe'],
    ['CBEBirr', 'cbe'],
    ['127', 'telebirr'],
    ['telebirr', 'telebirr'],
    ['Awash Bank', 'awash'],
    ['AwashBirr', 'awash'],
    ['DashenBank', 'dashen'],
    ['BOA', 'boa'],
    ['M-PESA', 'mpesa'],
    ['Coopbank', 'coop'],
    ['COOP', 'coop'],
    ['Cooperative Bank of Oromia', 'coop'],
    ['Hibret', 'hibret'],
    ['HibretBank', 'hibret'],
    ['Wegagen', 'wegagen'],
    ['WegagenBank', 'wegagen'],
    ['NIB', 'nib'],
    ['NIB Bank', 'nib'],
    ['ZemenBank', 'zemen'],
    ['AmharaBank', 'amhara'],
    ['AbayBank', 'abay'],
    ['EnatBank', 'enat'],
    ['OromiaBank', 'oromia'],
    ['Siinqee', 'siinqee'],
    ['BunnaBank', 'bunna'],
    ['BerhanBank', 'berhan'],
    ['AddisBank', 'addis'],
    ['GlobalBank', 'global'],
    ['LIB', 'lion'],
    ['LionBank', 'lion'],
    ['TsehayBank', 'tsehay'],
    ['GadaaBank', 'gadaa'],
    ['HijraBank', 'hijra'],
    ['ZamZam Bank', 'zamzam'],
    ['AhaduBank', 'ahadu'],
    ['GohBetoch', 'gohbetoch'],
    ['SidamaBank', 'sidama'],
    ['ShabelleBank', 'shabelle'],
    ['RammisBank', 'rammis'],
    ['TsedeyBank', 'tsedey'],
    ['Kacha', 'kacha'],
    ['ebirr', 'ebirr'],
    ['HelloCash', 'hellocash'],
    ['StarPay', 'starpay'],
    ['Mom', 'other'],
    ['Liberty', 'other'],
    ['Nibret', 'other'],
    ['0911000000', 'other'],
  ])('%s → %s', (address, bank) => {
    expect(identifySender(address).bank).toBe(bank);
  });

  it('every registry bank has a label, 1–2 char initials and a dark hex colour', () => {
    for (const [key, b] of Object.entries(BANKS)) {
      expect(bankLabel(key as BankKey)).toBe(b.label);
      expect(b.initials.length).toBeGreaterThanOrEqual(1);
      expect(b.initials.length).toBeLessThanOrEqual(2);
      expect(b.color).toMatch(/^#[0-9A-F]{6}$/i);
    }
    expect(bankLabel('other')).toBe('Other');
  });
});

describe('bank named in the body', () => {
  it('uses a sign-off or a leading name', () => {
    expect(bankFromBody('Dear customer, ... Thank you for banking with Hibret Bank.')).toBe('hibret');
    expect(bankFromBody('Wegagen Bank: your account was debited')).toBe('wegagen');
    expect(bankFromBody('Dear Customer, ETB 50 debited. Thanks for using Siinqee Bank')).toBe('siinqee');
  });
  it('ignores a bank that is only the other side of the transfer', () => {
    expect(bankFromBody('You have transferred ETB 100 to Commercial Bank of Ethiopia account 1000')).toBeNull();
    expect(bankFromBody('ETB 100 sent to telebirr 0911000000. Thank you for banking with Abay Bank')).toBe('abay');
  });
  it('is not ambiguous', () => {
    expect(bankFromBody('Thank you for banking with Enat Bank. Thank you for using Kacha')).toBeNull();
  });
  it('identifySender falls back to the body for unknown short codes, never for phone numbers', () => {
    const body = 'Your account has been debited with ETB 10.00. Thank you for banking with Zemen Bank.';
    expect(identifySender('8388', body).bank).toBe('zemen');
    expect(identifySender('+251911000000', body).bank).toBe('other');
  });
  it('says whether the bank came from the sender id or only from the text', () => {
    const body = 'Your account has been debited with ETB 10.00. Thank you for banking with Hibret Bank.';
    expect(identifySender('HibretBank', body)).toMatchObject({ bank: 'hibret', via: 'sender' });
    expect(identifySender('8456', body)).toMatchObject({ bank: 'hibret', via: 'body' });
    expect(identifySender('8456', 'hello')).toMatchObject({ bank: 'other', via: 'none' });
    expect(isTrustedBankSender('Hibret Bank')).toBe(true);
    expect(isTrustedBankSender('8456')).toBe(false);
  });
  it('gives high confidence only to sender-id matches', () => {
    const body = 'Your account ****9988 has been debited with ETB 400.00. Current Balance: ETB 600.00. Thank you for banking with Hibret Bank.';
    expect(parseSms('8456', body)).toMatchObject({ ok: true, bank: 'hibret', confidence: 'low' });
    expect(parseSms('HibretBank', body)).toMatchObject({ ok: true, bank: 'hibret', confidence: 'high' });
  });
});

describe('looksLikeBankSender', () => {
  it('suggests registry senders and money-talking unknowns', () => {
    expect(looksLikeBankSender('Hibret', 'Welcome')).toBe(true);
    expect(looksLikeBankSender('8899', 'Acct ****1234 debited ETB1,250.00')).toBe(true);
    expect(looksLikeBankSender('8899', 'Thank you for banking with Tsedey Bank. ETB 50')).toBe(true);
    expect(looksLikeBankSender('Friend', 'See you at 5')).toBe(false);
  });
});

type Case = {
  name: string;
  address: string;
  body: string;
  expect:
    | { bank?: BankKey; kind: string; direction: 'debit' | 'credit'; amount: number; fee?: number; balanceAfter?: number; counterparty?: string; reference?: string; accountMasked?: string }
    | { ok: false; reason: 'ignore' | 'review' };
};

const CASES: Case[] = [
  // ----- per bank -----
  {
    name: 'Coopbank debit, Avail. Bal',
    address: 'Coopbank',
    body: 'Dear Customer, your account 1000****7788 has been debited with ETB 1,250.00 on 12-Dec-2026. Avail. Bal: ETB 4,300.25. Ref No FT26346QWERT1. Coopbank',
    expect: { bank: 'coop', kind: 'purchase', direction: 'debit', amount: 1250, balanceAfter: 4300.25, reference: 'FT26346QWERT1', accountMasked: '1000****7788' },
  },
  {
    name: 'Hibret credited from person',
    address: 'HibretBank',
    body: 'Dear Customer, your account XXXX4455 has been credited with ETB 3,000.00 from Kebede Test on 10/12/2026. Your available balance is ETB 8,120.00. Thank you for banking with Hibret Bank.',
    expect: { bank: 'hibret', kind: 'transfer_in', direction: 'credit', amount: 3000, balanceAfter: 8120, counterparty: 'Kebede Test', accountMasked: 'XXXX4455' },
  },
  {
    name: 'Wegagen transfer to, Ref',
    address: 'Wegagen',
    body: 'Wegagen Bank: Transfer of ETB 700.00 to Almaz Sample Ref: WB12345678 was successful. Current Balance: ETB 2,400.00',
    expect: { bank: 'wegagen', kind: 'transfer_out', direction: 'debit', amount: 700, balanceAfter: 2400, counterparty: 'Almaz Sample', reference: 'WB12345678' },
  },
  {
    name: 'NIB ATM cash withdrawal',
    address: 'NIB',
    body: 'NIB: ATM cash withdrawal of ETB 2,000.00 at Piassa Branch ATM on 11/12/2026. Bal: ETB 6,500.00',
    expect: { bank: 'nib', kind: 'withdrawal', direction: 'debit', amount: 2000, balanceAfter: 6500, counterparty: 'Piassa Branch ATM' },
  },
  {
    name: 'Zemen POS purchase at merchant',
    address: 'ZemenBank',
    body: 'Dear Customer, POS purchase of ETB 450.00 at Fake Coffee House on 12/12/2026 14:02. Available Balance ETB 9,550.00. Zemen Bank',
    expect: { bank: 'zemen', kind: 'purchase', direction: 'debit', amount: 450, balanceAfter: 9550, counterparty: 'Fake Coffee House' },
  },
  {
    name: 'Amhara Bank bill payment',
    address: 'AmharaBank',
    body: 'Dear Customer, bill payment of ETB 320.50 to Ethiopian Electric Utility was successful. TXN ID: AMB9988776. Balance: ETB 1,679.50',
    expect: { bank: 'amhara', kind: 'purchase', direction: 'debit', amount: 320.5, balanceAfter: 1679.5, counterparty: 'Ethiopian Electric Utility', reference: 'AMB9988776' },
  },
  {
    name: 'Abay Bank deposited to your account',
    address: 'AbayBank',
    body: 'Dear Customer, ETB 5,000.00 has been deposited to your account 2001****9090 by Test Trading. Current Balance is ETB 12,000.00. Abay Bank',
    expect: { bank: 'abay', kind: 'transfer_in', direction: 'credit', amount: 5000, balanceAfter: 12000, counterparty: 'Test Trading', accountMasked: '2001****9090' },
  },
  {
    name: 'Enat Bank cash deposit',
    address: 'EnatBank',
    body: 'Cash deposit of ETB 1,000.00 to your account ****3321. Your balance is ETB 1,950.00. Enat Bank',
    expect: { bank: 'enat', kind: 'deposit', direction: 'credit', amount: 1000, balanceAfter: 1950 },
  },
  {
    name: 'Oromia Bank paid ETB X to',
    address: 'OromiaBank',
    body: 'You have paid ETB 230.00 to Sample Pharmacy. Transaction ID: OB55443322. Avail Bal ETB 770.00',
    expect: { bank: 'oromia', kind: 'purchase', direction: 'debit', amount: 230, balanceAfter: 770, counterparty: 'Sample Pharmacy', reference: 'OB55443322' },
  },
  {
    name: 'Siinqee amount after the currency word, no thousands separator',
    address: 'Siinqee',
    body: 'Your account 1234****56 was debited by 1500.00 ETB for transfer to Chaltu Example. Balance: 2500.00 ETB',
    expect: { bank: 'siinqee', kind: 'transfer_out', direction: 'debit', amount: 1500, balanceAfter: 2500, counterparty: 'Chaltu Example' },
  },
  {
    name: 'Bunna glued ETB amount',
    address: 'BunnaBank',
    body: 'Dear Customer your A/C ****5566 has been debited with ETB1250 . Your Current Balance is ETB3,750.00',
    expect: { bank: 'bunna', kind: 'purchase', direction: 'debit', amount: 1250, balanceAfter: 3750 },
  },
  {
    name: 'Berhan Birr amount, received',
    address: 'BerhanBank',
    body: 'You have received Birr 1,250 from Test Person. Your new balance is Birr 3,000. Berhan Bank',
    expect: { bank: 'berhan', kind: 'transfer_in', direction: 'credit', amount: 1250, balanceAfter: 3000, counterparty: 'Test Person' },
  },
  {
    name: 'Addis International transferred',
    address: 'AddisBank',
    body: 'Dear Customer, ETB 600.00 has been transferred to Dawit Fakename from your account ****8080. Ref FT26340ZZZ999. Ledger Balance ETB 1,400.00',
    expect: { bank: 'addis', kind: 'transfer_out', direction: 'debit', amount: 600, balanceAfter: 1400, counterparty: 'Dawit Fakename', reference: 'FT26340ZZZ999' },
  },
  {
    name: 'Global Bank Dr abbreviation',
    address: 'GlobalBank',
    body: 'Global Bank: A/C ****7001 Dr ETB 90.00 on 01/12/2026. Bal ETB 910.00',
    expect: { bank: 'global', kind: 'purchase', direction: 'debit', amount: 90, balanceAfter: 910 },
  },
  {
    name: 'Lion Cr abbreviation',
    address: 'LIB',
    body: 'LIB: A/C ****7002 Cr ETB 400.00 on 01/12/2026. Bal ETB 1,310.00',
    expect: { bank: 'lion', kind: 'transfer_in', direction: 'credit', amount: 400, balanceAfter: 1310 },
  },
  {
    name: 'Tsehay airtime top-up',
    address: 'TsehayBank',
    body: 'Airtime top-up of ETB 50.00 for 0911000000 was successful. Balance ETB 450.00. Tsehay Bank',
    expect: { bank: 'tsehay', kind: 'airtime', direction: 'debit', amount: 50, balanceAfter: 450, counterparty: 'Airtime' },
  },
  {
    name: 'Gadaa withdrawn',
    address: 'GadaaBank',
    body: 'ETB 3,000.00 has been withdrawn from your account ****1111 on 05/12/2026. Available balance: ETB 2,000.00',
    expect: { bank: 'gadaa', kind: 'withdrawal', direction: 'debit', amount: 3000, balanceAfter: 2000 },
  },
  {
    name: 'Hijra salary',
    address: 'HijraBank',
    body: 'Your account ****2222 has been credited with ETB 18,500.00 Salary payment. Current balance ETB 19,000.00',
    expect: { bank: 'hijra', kind: 'salary', direction: 'credit', amount: 18500, balanceAfter: 19000 },
  },
  {
    name: 'ZamZam sent to',
    address: 'ZamZamBank',
    body: 'You have sent ETB 250.00 to Ahmed Example on 03/12/2026. Ref: ZZ20261203A1. Balance ETB 750.00',
    expect: { bank: 'zamzam', kind: 'transfer_out', direction: 'debit', amount: 250, balanceAfter: 750, counterparty: 'Ahmed Example', reference: 'ZZ20261203A1' },
  },
  {
    name: 'Ahadu payment of ETB X to',
    address: 'AhaduBank',
    body: 'Payment of ETB 1,100.00 to Sample Supermarket completed. Ref No AH7766554. Avail. Bal ETB 900.00',
    expect: { bank: 'ahadu', kind: 'purchase', direction: 'debit', amount: 1100, balanceAfter: 900, counterparty: 'Sample Supermarket', reference: 'AH7766554' },
  },
  {
    name: 'Goh Betoch credited',
    address: 'GohBetoch',
    body: 'Your account XXXXXX3030 is credited with ETB 2,500.00. Available Balance ETB 4,000.00',
    expect: { bank: 'gohbetoch', kind: 'transfer_in', direction: 'credit', amount: 2500, balanceAfter: 4000, accountMasked: 'XXXXXX3030' },
  },
  {
    name: 'Sidama debited',
    address: 'SidamaBank',
    body: 'Dear Customer, your account ****4040 was debited ETB 75.00. Balance ETB 925.00',
    expect: { bank: 'sidama', kind: 'purchase', direction: 'debit', amount: 75, balanceAfter: 925 },
  },
  {
    name: 'Shabelle transfer',
    address: 'ShabelleBank',
    body: 'You have transferred ETB 800.00 to Farah Sample. Balance ETB 200.00. Shabelle Bank',
    expect: { bank: 'shabelle', kind: 'transfer_out', direction: 'debit', amount: 800, balanceAfter: 200, counterparty: 'Farah Sample' },
  },
  {
    name: 'Rammis received',
    address: 'RammisBank',
    body: 'You have received ETB 150.00 from Test Sender. Balance ETB 1,150.00',
    expect: { bank: 'rammis', kind: 'transfer_in', direction: 'credit', amount: 150, balanceAfter: 1150, counterparty: 'Test Sender' },
  },
  {
    name: 'Tsedey debit',
    address: 'TsedeyBank',
    body: 'Your account ****5050 has been debited with ETB 60.00. Balance ETB 340.00',
    expect: { bank: 'tsedey', kind: 'purchase', direction: 'debit', amount: 60, balanceAfter: 340 },
  },
  {
    name: 'Kacha paid',
    address: 'Kacha',
    body: 'You have paid ETB 120.00 to Sample Shop. Your Kacha wallet balance is ETB 380.00',
    expect: { bank: 'kacha', kind: 'purchase', direction: 'debit', amount: 120, balanceAfter: 380, counterparty: 'Sample Shop' },
  },
  {
    name: 'ebirr received',
    address: 'ebirr',
    body: 'You have received ETB 200.00 from Fake Name. Your ebirr balance is ETB 260.00',
    expect: { bank: 'ebirr', kind: 'transfer_in', direction: 'credit', amount: 200, balanceAfter: 260, counterparty: 'Fake Name' },
  },
  {
    name: 'HelloCash transfer',
    address: 'HelloCash',
    body: 'You have transferred ETB 90.00 to Sample Agent. Balance: ETB 10.00',
    expect: { bank: 'hellocash', kind: 'transfer_out', direction: 'debit', amount: 90, balanceAfter: 10, counterparty: 'Sample Agent' },
  },
  {
    name: 'StarPay payment',
    address: 'StarPay',
    body: 'Payment of ETB 35.00 to Test Taxi successful. Balance ETB 65.00',
    expect: { bank: 'starpay', kind: 'purchase', direction: 'debit', amount: 35, balanceAfter: 65, counterparty: 'Test Taxi' },
  },
  // ----- unknown sender, bank named in body -----
  {
    name: 'unknown short code, Hibret named in sign-off',
    address: '8456',
    body: 'Dear Customer, your account ****9988 has been debited with ETB 400.00. Current Balance: ETB 600.00. Thank you for banking with Hibret Bank.',
    expect: { bank: 'hibret', kind: 'purchase', direction: 'debit', amount: 400, balanceAfter: 600 },
  },
  // ----- Amharic -----
  {
    name: 'Amharic debit ተቀንሷል with ቀሪ ሂሳብ፡',
    address: 'Coopbank',
    body: 'ውድ ደንበኛ ከሂሳብዎ 500.00 ብር ተቀንሷል። ቀሪ ሂሳብ፡ 1,500.00 ብር',
    expect: { bank: 'coop', kind: 'purchase', direction: 'debit', amount: 500, balanceAfter: 1500 },
  },
  {
    name: 'Amharic credit ገቢ ተደርጓል',
    address: 'AbayBank',
    body: 'ውድ ደንበኛ 2,000.00 ብር ወደ ሂሳብዎ ገቢ ተደርጓል። ቀሪ ሂሳብዎ 5,000.00 ብር ነው።',
    expect: { bank: 'abay', kind: 'transfer_in', direction: 'credit', amount: 2000, balanceAfter: 5000 },
  },
  {
    name: 'Amharic transfer ተላልፏል',
    address: 'EnatBank',
    body: 'ውድ ደንበኛ 300 ብር ወደ ሰላም ሙከራ ተላልፏል። ቀሪ ሂሳብዎ 700 ብር ነው።',
    expect: { bank: 'enat', kind: 'transfer_out', direction: 'debit', amount: 300, balanceAfter: 700, counterparty: 'ሰላም ሙከራ' },
  },
  // ----- reversals -----
  {
    name: 'reversal credited back',
    address: 'Wegagen',
    body: 'Dear Customer, ETB 700.00 has been reversed and credited to your account ****1234. Balance ETB 3,100.00',
    expect: { bank: 'wegagen', kind: 'deposit', direction: 'credit', amount: 700, balanceAfter: 3100, counterparty: 'Reversal' },
  },
  {
    name: 'refund to your account',
    address: 'Kacha',
    body: 'A refund of ETB 120.00 has been refunded to your wallet. Balance ETB 500.00',
    expect: { kind: 'deposit', direction: 'credit', amount: 120, counterparty: 'Refund' },
  },
  // ----- negatives -----
  { name: 'OTP', address: 'Hibret', body: 'Your OTP is 449911. It expires in 5 minutes.', expect: { ok: false, reason: 'ignore' } },
  { name: 'activation code', address: 'Coopbank', body: 'Coopay activation code: 773311', expect: { ok: false, reason: 'ignore' } },
  { name: 'loan offer promo', address: 'Siinqee', body: 'You are eligible for a loan of up to ETB 50,000. Apply now via our app!', expect: { ok: false, reason: 'ignore' } },
  { name: 'win promo', address: 'Wegagen', body: 'Deposit ETB 1,000 and win a car! Congratulations to last month winners.', expect: { ok: false, reason: 'ignore' } },
  { name: 'failed transfer', address: 'AbayBank', body: 'Your transfer of ETB 500.00 to Test Person failed. Please try again.', expect: { ok: false, reason: 'ignore' } },
  { name: 'declined POS', address: 'NIB', body: 'POS purchase of ETB 2,000.00 was declined due to insufficient balance.', expect: { ok: false, reason: 'ignore' } },
  { name: 'failed but reversed → review', address: 'Zemen', body: 'Transaction of ETB 300.00 failed. The amount has been reversed to your account.', expect: { ok: false, reason: 'review' } },
  { name: 'reversal without credit wording → review', address: 'Zemen', body: 'Your transaction Ref FT26340AAA111 of ETB 300.00 has been reversed.', expect: { ok: false, reason: 'review' } },
  {
    name: 'tx with a "never share your PIN" footer is still imported',
    address: 'AmharaBank',
    body: 'Your account ****1212 has been debited with ETB 80.00. Balance ETB 920.00. Never share your PIN with anyone.',
    expect: { bank: 'amhara', kind: 'purchase', direction: 'debit', amount: 80, balanceAfter: 920 },
  },
];

describe('parseSms across banks and phrasings', () => {
  it.each(CASES.map((c) => [c.name, c] as const))('%s', (_n, c) => {
    const r = parseSms(c.address, c.body);
    if ('ok' in c.expect) {
      expect(r).toMatchObject({ ok: false, reason: c.expect.reason });
      return;
    }
    const e = c.expect;
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    if (e.bank) {
      expect(r.bank).toBe(e.bank);
      // A bank found only in the text (unknown sender id) is a label, not proof.
      expect(r.confidence).toBe(isTrustedBankSender(c.address) ? 'high' : 'low');
    }
    expect(r.kind).toBe(e.kind);
    expect(r.direction).toBe(e.direction);
    expect(r.amount).toBe(birr(e.amount));
    if (e.fee !== undefined) expect(r.fee).toBe(birr(e.fee));
    if (e.balanceAfter !== undefined) expect(r.balanceAfter).toBe(birr(e.balanceAfter));
    if (e.counterparty !== undefined) expect(r.counterparty).toBe(e.counterparty);
    if (e.reference !== undefined) expect(r.reference).toBe(e.reference);
    if (e.accountMasked !== undefined) expect(r.accountMasked).toBe(e.accountMasked);
  });
});
