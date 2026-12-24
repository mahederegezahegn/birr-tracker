import type { Santim } from '@/data/types';

export type AmountRole = 'main' | 'balance' | 'fee' | 'total';

export type FoundAmount = { value: Santim; index: number; role: AmountRole };

const NUM = String.raw`(\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?|\d+(?:\.\d{1,2})?)`;
// "Br" only as a word of its own: "7 Brothers" is not ETB 7.
const CUR = String.raw`(?:ETB\.?|Birr|ብር|(?<![A-Za-z])Br(?![A-Za-z])\.?)`;
// "ETB 1,250.00", "ETB1,250", "ETB. 90", "Birr 850.00", "1,500 ETB", "350.00 ብር"
const AMOUNT_RE = new RegExp(String.raw`${CUR}\s?${NUM}|${NUM}\s?${CUR}`, 'gi');

// "Current Balance is", "Avail. Bal:", "Bal.", "ቀሪ ሂሳብዎ", "ቀሪ ሂሳብ፡"
const BALANCE_CTX = /(balance|\bbal\.?|ቀሪ ሂሳብ(ዎ)?|ቀሪ)\s*(is|of|now|[:፡=])?\s*$/i;
const BALANCE_CTX_WIDE =
  /(current|available|avail\.?|ledger|new|e-?money account|remaining)?\s*balance[^.]{0,25}$|ቀሪ ሂሳብዎ[^.]{0,10}$|\b(avail\.?|available|current|cur\.?|ledger)?\s*bal\.?\s*(is|[:=])?\s*$/i;
// "(?:[^.]|\.\d)" lets the context run across decimals, e.g. "Service charge ETB2.10ETB0.11".
// "charge(?!d)": "you have been charged ETB 500" is the amount itself, not a fee.
const FEE_CTX = /(s\.?\s?charge|service\s*(fee|charge)|charge(?!d)|fee|vat(?:[^.]|\.\d){0,20}|commission|disaster recovery|የአገልግሎት ክፍያ|ኮሚሽን)(?:[^.]|\.\d){0,15}$/i;
const TOTAL_CTX = /total(\s+of|\s+amount)?\s*$/i;

export function toSantim(text: string): Santim {
  return Math.round(parseFloat(text.replace(/,/g, '')) * 100);
}

/** All currency amounts in the text, each tagged with the role its preceding words suggest. */
export function findAmounts(text: string): FoundAmount[] {
  const out: FoundAmount[] = [];
  for (const m of text.matchAll(AMOUNT_RE)) {
    const raw = m[1] ?? m[2];
    if (!raw) continue;
    const before = text.slice(Math.max(0, m.index - 45), m.index);
    let role: AmountRole = 'main';
    if (BALANCE_CTX.test(before) || BALANCE_CTX_WIDE.test(before)) role = 'balance';
    else if (TOTAL_CTX.test(before)) role = 'total';
    else if (FEE_CTX.test(before)) role = 'fee';
    out.push({ value: toSantim(raw), index: m.index, role });
  }
  return out;
}

export function pickAmounts(text: string) {
  const all = findAmounts(text);
  const main = all.find((a) => a.role === 'main');
  const balance = all.filter((a) => a.role === 'balance').pop();
  const total = all.find((a) => a.role === 'total');
  const listedFees = all.filter((a) => a.role === 'fee').reduce((s, a) => s + a.value, 0);
  // Prefer "total − amount": it also counts fees written without a currency
  // (CBE's "Disaster Recovery(5%) of 0.05"). When total == amount, fees are already inside it.
  let fee: number | undefined = listedFees || undefined;
  if (main && total) fee = total.value > main.value ? total.value - main.value : undefined;
  return { main: main?.value, balance: balance?.value, fee, any: all[0]?.value };
}
