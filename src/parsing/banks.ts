/**
 * The one list of Ethiopian banks and wallets the app recognises.
 *
 * `sender` runs against the normalised sender id (see normalizeSender: lowercase alphanumerics),
 * so "Hibret Bank", "HIBRET-BANK" and "HibretBank" all become "hibretbank".
 * Patterns match the bank NAME rather than guessed short codes wherever possible.
 * `body` finds the bank's name inside the message text; it is only used when the sender is unknown.
 *
 * Colours are approximations of each brand, darkened so white initials stay readable.
 * Add a real (masked) SMS to __tests__ before tightening any pattern.
 */
import type { BankKey } from '@/data/types';

export type KnownBank = Exclude<BankKey, 'other'>;

export type BankInfo = {
  /** Full name, shown when picking senders. */
  name: string;
  /** Short label for accounts and lists. */
  label: string;
  /** 1–2 characters: widget avatars are 22 dp. */
  initials: string;
  color: `#${string}`;
  sender: RegExp;
  body: RegExp;
};

export const BANKS: Record<KnownBank, BankInfo> = {
  cbe: { name: 'Commercial Bank (CBE)', label: 'CBE', initials: 'CB', color: '#6B2C91', sender: /^(cbe|cbebirr|commercialbank)/, body: /commercial bank of ethiopia|\bCBE\b/i },
  telebirr: { name: 'telebirr', label: 'telebirr', initials: 'tb', color: '#0A6EB4', sender: /^(127|telebirr|ethiotelecom)$/, body: /\btelebirr\b/i },
  awash: { name: 'Awash Bank', label: 'Awash', initials: 'AW', color: '#B45309', sender: /^awash/, body: /\bawash\b/i },
  dashen: { name: 'Dashen Bank', label: 'Dashen', initials: 'DB', color: '#1F3C88', sender: /^dashen/, body: /\bdashen\b/i },
  boa: { name: 'Bank of Abyssinia (BOA)', label: 'BOA', initials: 'BA', color: '#9A6412', sender: /^(boa|abyssinia|bankofabyssinia)/, body: /\babyssinia\b|\bBoA\b/i },
  mpesa: { name: 'M-Pesa Ethiopia', label: 'M-Pesa', initials: 'M', color: '#2E7D32', sender: /^(mpesa|safaricom)/, body: /\bm-?pesa\b|\bsafaricom\b/i },
  coop: { name: 'Cooperative Bank of Oromia', label: 'Coopbank', initials: 'CO', color: '#0077B6', sender: /^(coop|cbo$|cooperativebank)/, body: /cooperative bank of oromia|\bcoop ?bank\b|\bCBO\b/i },
  hibret: { name: 'Hibret Bank', label: 'Hibret', initials: 'HB', color: '#7A1F5C', sender: /^(hibret|unitedbank)/, body: /\bhibret\b/i },
  wegagen: { name: 'Wegagen Bank', label: 'Wegagen', initials: 'WB', color: '#C2410C', sender: /^wegagen/, body: /\bwegagen\b/i },
  nib: { name: 'Nib International Bank', label: 'NIB', initials: 'NB', color: '#7F1D1D', sender: /^(nib|nibbank|nibinternational\w*)$/, body: /nib international bank|\bNIB bank\b/i },
  zemen: { name: 'Zemen Bank', label: 'Zemen', initials: 'ZB', color: '#991B1B', sender: /^zemen/, body: /\bzemen bank\b/i },
  amhara: { name: 'Amhara Bank', label: 'Amhara', initials: 'AB', color: '#0E7490', sender: /^amharabank/, body: /\bamhara bank\b/i },
  abay: { name: 'Abay Bank', label: 'Abay', initials: 'AY', color: '#1D4ED8', sender: /^abay/, body: /\babay bank\b/i },
  enat: { name: 'Enat Bank', label: 'Enat', initials: 'EB', color: '#9D174D', sender: /^enat/, body: /\benat bank\b/i },
  oromia: { name: 'Oromia Bank', label: 'Oromia', initials: 'OB', color: '#15803D', sender: /^(oromiabank|oromiainternational|oib$)/, body: /\boromia (international )?bank\b/i },
  siinqee: { name: 'Siinqee Bank', label: 'Siinqee', initials: 'SB', color: '#4D7C0F', sender: /^siinqee/, body: /\bsiinqee\b/i },
  bunna: { name: 'Bunna Bank', label: 'Bunna', initials: 'BU', color: '#78350F', sender: /^bunna/, body: /\bbunna (international )?bank\b/i },
  berhan: { name: 'Berhan Bank', label: 'Berhan', initials: 'BB', color: '#A16207', sender: /^berhan/, body: /\bberhan (international )?bank\b/i },
  addis: { name: 'Addis International Bank', label: 'Addis', initials: 'AD', color: '#334155', sender: /^addis(bank|int|international)/, body: /\baddis international bank\b/i },
  global: { name: 'Global Bank Ethiopia', label: 'Global', initials: 'GB', color: '#0369A1', sender: /^globalbank/, body: /\bglobal bank\b/i },
  lion: { name: 'Lion International Bank', label: 'Lion', initials: 'LB', color: '#92400E', sender: /^(lib|libbank)$|^lion(bank|int)/, body: /\blion international bank\b|\blion bank\b/i },
  tsehay: { name: 'Tsehay Bank', label: 'Tsehay', initials: 'TS', color: '#B45309', sender: /^tsehay/, body: /\btsehay bank\b/i },
  gadaa: { name: 'Gadaa Bank', label: 'Gadaa', initials: 'GD', color: '#166534', sender: /^gadaa/, body: /\bgadaa bank\b/i },
  hijra: { name: 'Hijra Bank', label: 'Hijra', initials: 'HJ', color: '#047857', sender: /^hijra/, body: /\bhijra bank\b/i },
  zamzam: { name: 'ZamZam Bank', label: 'ZamZam', initials: 'ZZ', color: '#065F46', sender: /^zamzam/, body: /\bzam ?zam bank\b/i },
  ahadu: { name: 'Ahadu Bank', label: 'Ahadu', initials: 'AH', color: '#5B21B6', sender: /^ahadu/, body: /\bahadu bank\b/i },
  gohbetoch: { name: 'Goh Betoch Bank', label: 'Goh Betoch', initials: 'GH', color: '#3730A3', sender: /^gohbetoch/, body: /\bgoh betoch\b/i },
  sidama: { name: 'Sidama Bank', label: 'Sidama', initials: 'SD', color: '#9F1239', sender: /^sidamabank/, body: /\bsidama bank\b/i },
  shabelle: { name: 'Shabelle Bank', label: 'Shabelle', initials: 'SH', color: '#0F766E', sender: /^shabelle/, body: /\bshabelle bank\b/i },
  rammis: { name: 'Rammis Bank', label: 'Rammis', initials: 'RB', color: '#6D28D9', sender: /^rammis/, body: /\brammis bank\b/i },
  tsedey: { name: 'Tsedey Bank', label: 'Tsedey', initials: 'TB', color: '#BE123C', sender: /^tsedey/, body: /\btsedey bank\b/i },
  kacha: { name: 'Kacha Digital Wallet', label: 'Kacha', initials: 'K', color: '#7C3AED', sender: /^kacha/, body: /\bkacha\b/i },
  ebirr: { name: 'ebirr', label: 'ebirr', initials: 'eB', color: '#0284C7', sender: /^ebirr/, body: /\be-?birr\b/i },
  hellocash: { name: 'HelloCash', label: 'HelloCash', initials: 'HC', color: '#BE185D', sender: /^hellocash/, body: /\bhello ?cash\b/i },
  starpay: { name: 'StarPay', label: 'StarPay', initials: 'SP', color: '#4338CA', sender: /^starpay/, body: /\bstar ?pay\b/i },
};

export const OTHER_BANK = { name: 'Other', label: 'Other', initials: '•', color: '#546E7A' as `#${string}` };

/**
 * Specific patterns first: "cooperativebankoforomia" must hit coop, not oromia;
 * "cbebirr" must hit cbe, not ebirr. Object order already does this; keep it.
 */
export const BANK_LIST = Object.entries(BANKS) as [KnownBank, BankInfo][];

export function bankInfo(bank: BankKey) {
  return bank === 'other' ? OTHER_BANK : BANKS[bank];
}

/** Bank from a normalised sender id, or null. */
export function bankFromSenderKey(key: string): KnownBank | null {
  return BANK_LIST.find(([, b]) => b.sender.test(key))?.[0] ?? null;
}

// "Thanks for banking with X", "Thank you for using X", "Dear X customer", "X:" at the very start.
const STRONG_BEFORE = /(banking with|for using|for choosing|thank you,?|thanks,?|regards,?|dear)\s*(the\s+)?$/i;
// "to telebirr", "from Commercial Bank of Ethiopia": the other side of the transfer, not the sender.
const COUNTERPARTY_BEFORE = /\b(to|from|via|into|by|of|with)\s+(the\s+|your\s+|a\s+)?$/i;

/**
 * Bank named in the message text. A name in a sign-off or at the very start wins; otherwise a
 * bank counts only when it is the ONLY one named ("transferred to Commercial Bank of Ethiopia"
 * inside another bank's SMS must not relabel it).
 */
export function bankFromBody(body: string): KnownBank | null {
  const found: { bank: KnownBank; strong: boolean }[] = [];
  for (const [bank, info] of BANK_LIST) {
    const m = body.match(info.body);
    if (!m || m.index == null) continue;
    const before = body.slice(Math.max(0, m.index - 25), m.index);
    const strong = m.index < 3 || STRONG_BEFORE.test(before);
    if (!strong && COUNTERPARTY_BEFORE.test(before)) continue;
    found.push({ bank, strong });
  }
  const strong = found.filter((f) => f.strong);
  if (strong.length === 1) return strong[0].bank;
  if (strong.length === 0 && found.length === 1) return found[0].bank;
  return null;
}
