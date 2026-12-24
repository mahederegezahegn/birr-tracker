/**
 * Turns one bank/wallet SMS into a transaction, or says why it couldn't.
 *
 * A keyword engine shared by all banks (see banks.ts for the bank list). The patterns are written
 * from known Ethiopian bank SMS styles but MUST be checked against real samples: add each
 * real (masked) SMS to src/parsing/__tests__/fixtures.ts with the expected result.
 */
import type { BankKey } from '@/data/types';

import { pickAmounts } from './amounts';
import { bankInfo } from './banks';
import { identifySender } from './senders';
import type { ParseResult, TxKind } from './types';

/** One-time codes: always dropped. */
const OTP = /\b(otp|one[- ]time (password|pin|code)|verification code|activation code|security code|secret code|is your code|code is)\b|የማረጋገጫ ኮድ/i;
/** Safety footers and marketing: dropped unless the SMS clearly reports a movement with a balance. */
const SAFETY = /\b(never share|do not share|don't share|password|pin code)\b/i;
const PROMO =
  /\b(promo|promotion|win|winner|lottery|bonus offer|dial \*|subscribe|congratulations|special offer|loan offer|apply now|you are eligible|eligible for|you can now borrow|get up to|loan limit)\b|ሽልማት|ያሸንፉ/i;
/** Nothing moved. */
const FAILED =
  /\b(failed|declined|unsuccessful|was not successful|not completed|could not be (processed|completed)|insufficient (balance|funds?)|rejected|cancell?ed)\b|አልተሳካም|አልተሳካ/i;
const REVERSAL = /\b(revers(ed|al)|refund(ed)?)\b|ተመላሽ/i;
/** A reversal that clearly put money back on the user's account. */
const REVERSAL_CREDIT = /\b(credited|refunded to your|returned to your|back to your|to your (account|a\/c|acct|wallet))\b|ገቢ/i;

/** `unless`: the rule is skipped when this matches too (unless `unlessNot` also matches). */
type Rule = { kind: TxKind; direction: 'debit' | 'credit'; re: RegExp; unless?: RegExp; unlessNot?: RegExp };

const ruleHits = (r: Rule, body: string) => r.re.test(body) && !(r.unless?.test(body) && !r.unlessNot?.test(body));

const ACCT = String.raw`\b(?:a\/c|acct?|account)\b[^.]{0,30}`;

// Order matters: the first rule that matches decides the kind.
const RULES: Rule[] = [
  { kind: 'airtime', direction: 'debit', re: /\bairtime\b|\brecharge\b|top[- ]?up|for package\b|\bbundle\b|ካርድ ሞልተዋል|የአየር ሰዓት|ጥቅል/i },
  { kind: 'withdrawal', direction: 'debit', re: /\batm\b|cash withdraw|withdrawn|withdrawal|\bcash ?out\b|ወጪ አድርገዋል|ገንዘብ አውጥተዋል/i },
  // "Your Salary Account 1**1234 has been debited" is not income: debit wording without credit wording skips salary.
  {
    kind: 'salary',
    direction: 'credit',
    re: /\b(salary|payroll)\b|ደመወዝ/i,
    unless: /\b(debited|transferr?ed|paid|withdrawn)\b|ተቀንሷል/i,
    unlessNot: /\b(credited|deposited|received)\b|ገቢ/i,
  },
  { kind: 'deposit', direction: 'credit', re: /\bcash deposit\b|\bdeposit of\b|ተቀማጭ/i },
  {
    kind: 'transfer_in',
    direction: 'credit',
    re: new RegExp(
      String.raw`\b(you have received|you received|has been credited|was credited|is credited|credited with|credited by|credited to your|received .{0,20}from|deposited|incoming transfer)\b|${ACCT}\bCr\b|ተቀብለዋል|ገቢ (ተደርጓል|ሆኗል|ተደርጎልዎታል)|ወደ (ሂሳብዎ|አካውንትዎ)`,
      'i',
    ),
  },
  {
    kind: 'transfer_out',
    direction: 'debit',
    re: /\b(you have (successfully )?(sent|transferr?ed)|transferr?ed .{0,40}\bto\b|transfer(red)? to\b|transfer of .{0,30} to|sent .{0,30}\bto\b|fund transfer)\b|ልከዋል|አስተላልፈዋል|ተላልፏል/i,
  },
  {
    kind: 'purchase',
    direction: 'debit',
    re: new RegExp(String.raw`\b(paid|payment|purchase[d]?|debited|debit of|pos|bill)\b|${ACCT}\bDr\b|ከፍለዋል|ተቀንሷል|ወጪ (ተደርጓል|ሆኗል)`, 'i'),
  },
  { kind: 'deposit', direction: 'credit', re: /\bcredited\b/i },
];

// A reference must contain a digit, so words like "successful" are never taken.
const ID = String.raw`((?=[A-Z0-9-]*\d)[A-Z0-9][A-Z0-9-]{5,})`;
const REFERENCE = [
  new RegExp(String.raw`\bRef(?:erence)?\.?\s*(?:No\.?|Number|ID)?\s*[:#.]?\s*${ID}`, 'i'),
  new RegExp(String.raw`\b(?:transaction|trans|txn|tran|trx)\.?\s*(?:number|no|id|ref)\.?\s*(?:is)?\s*[:#]?\s*${ID}`, 'i'),
  new RegExp(String.raw`\bTxn\s*[:#]?\s*${ID}`, 'i'),
  /[?&]id=([A-Z0-9]{6,})/i,
  // CBE mobile receipts carry no "Ref", but the receipt link id is unique per transaction.
  /mbreciept\.cbe\.com\.et\/([A-Za-z0-9-]{8,})/i,
  // Core-banking ids such as "FT26333ABCDE12" written without a label.
  /\b(FT\d{5}[A-Z0-9]{3,})\b/,
];

// "1**2222", "1*****4821", "****1902", "XXXX1234", "1000XXXX5678"
const ACCOUNT = /(\d{1,4}\*{2,}\d{2,4}|\*{2,}\d{3,4}|\d{0,6}[Xx]{3,}\d{3,4})/;

const STOP = String.raw`(?=\s*\(|\s+on\s|\s+with\s|\s+at\s\d|\s+account\b|\s+successfully\b|\s+(?:ref|via|for|from|completed|successful|done|txn|trans|transaction|avail|available|bal|balance|current|thank|thanks|dated|date|is|has|was)\b|\.\s|\.$|,|;|\s+-\s|\s+Your\b|\s+using\b|$)`;
const COUNTERPARTY: { re: RegExp; dir?: 'debit' | 'credit' }[] = [
  // CBE: "to account 1**2222 (Full Name)" / "from account 1**5555 (Full Name)"
  { re: /\bto account\s+[\d*Xx]+\s*\(([^)]+)\)/i, dir: 'debit' },
  { re: /\bfrom account\s+[\d*Xx]+\s*\(([^)]+)\)/i, dir: 'credit' },
  { re: new RegExp(String.raw`purchased from\s+(?:\d+\s*-\s*)?(.+?)${STOP}`, 'i') },
  { re: new RegExp(String.raw`\bfor POS\s+(.+?)${STOP}`, 'i') },
  { re: new RegExp(String.raw`\bpaid (?:ETB|Birr)?\s?[\d,.]+\s*(?:ETB|Birr)?\s+to\s+(.+?)${STOP}`, 'i'), dir: 'debit' },
  { re: new RegExp(String.raw`\bto\s+(?!your\b)(.+?)${STOP}`, 'i'), dir: 'debit' },
  { re: new RegExp(String.raw`\bfrom\s+(?!your\b)(.+?)${STOP}`, 'i'), dir: 'credit' },
  { re: new RegExp(String.raw`\bby\s+(?!your\b|the bank\b)(.+?)${STOP}`, 'i'), dir: 'credit' },
  { re: new RegExp(String.raw`\bat\s+(?!\d)(.+?)${STOP}`, 'i'), dir: 'debit' },
  { re: /ለ\s*(.+?)\s+(?:ከፍለዋል|ልከዋል|አስተላልፈዋል|ተላልፏል)/, dir: 'debit' },
  { re: /ወደ\s*(?!ሂሳብዎ|አካውንትዎ)(.+?)\s+(?:ልከዋል|አስተላልፈዋል|ተላልፏል)/, dir: 'debit' },
  { re: /ከ\s*(.+?)\s+(?:ተቀብለዋል|ገቢ)/, dir: 'credit' },
];

function cleanName(raw: string): string | undefined {
  const name = raw
    .replace(/\s+/g, ' ')
    .replace(/\b(PLC|S\.?C\.?|Share Company)\b\.?/gi, '')
    .replace(/[.,;:\s]+$/, '')
    .trim();
  if (!name || name.length < 2) return undefined;
  if (/^(your|the|account|acct|a\/c|you|me|us)\b/i.test(name)) return undefined;
  if (/^[\d*Xx\s+()-]+$/.test(name) && /\d/.test(name)) return undefined; // only a number
  if (/^(ETB|Birr|Br)\b/i.test(name)) return undefined;
  return name.length > 40 ? `${name.slice(0, 39)}…` : name;
}

function findCounterparty(body: string, direction: 'debit' | 'credit'): string | undefined {
  for (const p of COUNTERPARTY) {
    if (p.dir && p.dir !== direction) continue;
    const m = body.match(p.re);
    const name = m?.[1] && cleanName(m[1]);
    if (name) return name;
  }
  return undefined;
}

export function parseSms(address: string, rawBody: string): ParseResult {
  const body = rawBody.replace(/\s+/g, ' ').trim();
  // Unknown sender id: fall back to the bank the message names ("Thank you for banking with Hibret Bank").
  const { bank, via } = identifySender(address, body);

  if (OTP.test(body)) return { ok: false, bank, reason: 'ignore' };

  const amounts = pickAmounts(body);
  const rule = RULES.find((r) => ruleHits(r, body));
  // A real movement report states the new balance; marketing and safety notices don't.
  const reportsMovement = rule != null && amounts.main != null && amounts.balance != null;
  if ((SAFETY.test(body) || PROMO.test(body)) && !reportsMovement) return { ok: false, bank, reason: 'ignore' };

  const reversal = REVERSAL.test(body);
  if (FAILED.test(body)) {
    // "failed … reversed": money may have left and come back. Let the user decide.
    return reversal ? { ok: false, bank, reason: 'review', amountGuess: amounts.main ?? amounts.any } : { ok: false, bank, reason: 'ignore' };
  }

  const reference = REFERENCE.map((re) => body.match(re)?.[1]).find(Boolean);
  // The user's own account: "to your account 1**1111" (credit) or the first masked number otherwise.
  const accountMasked = body.match(/to your (?:account|a\/c|acct)\.?\s+([\d*Xx]+\d)/i)?.[1] ?? body.match(ACCOUNT)?.[1];
  // Only a known sender id is trusted; a bank named in the text alone could be anyone.
  const confidence = via === 'sender' ? 'high' : 'low';

  if (reversal) {
    if (!REVERSAL_CREDIT.test(body) || amounts.main == null) return { ok: false, bank, reason: 'review', amountGuess: amounts.main ?? amounts.any };
    return {
      ok: true,
      bank,
      kind: 'deposit',
      direction: 'credit',
      amount: amounts.main,
      balanceAfter: amounts.balance,
      counterparty: /refund/i.test(body) ? 'Refund' : 'Reversal',
      reference,
      accountMasked,
      confidence,
    };
  }

  if (!rule || amounts.main == null) {
    // Mentions money but we can't tell what happened → the user decides in "Needs review".
    const financial = amounts.any != null || /(account|acct|balance|transfer|loan|ቀሪ ሂሳብ)/i.test(body);
    return { ok: false, bank, reason: financial ? 'review' : 'ignore', amountGuess: amounts.main ?? amounts.any };
  }

  let counterparty: string | undefined;
  if (rule.kind === 'airtime') {
    const pkg = body.match(/for package\s+(.+?)\s+(?:for\s+\d|purchase made)/i)?.[1];
    const name = pkg && cleanName(pkg);
    counterparty = name ? `Ethio telecom · ${name}` : 'Airtime';
  } else if (rule.kind === 'withdrawal') {
    counterparty = findCounterparty(body, 'debit') ?? 'ATM withdrawal';
  } else {
    counterparty = findCounterparty(body, rule.direction);
  }

  return {
    ok: true,
    bank,
    kind: rule.kind,
    direction: rule.direction,
    amount: amounts.main,
    fee: amounts.fee,
    balanceAfter: amounts.balance,
    counterparty,
    reference,
    accountMasked,
    confidence,
  };
}

export function bankLabel(bank: BankKey): string {
  return bankInfo(bank).label;
}
