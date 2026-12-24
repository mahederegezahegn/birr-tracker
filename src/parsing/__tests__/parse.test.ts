import { findAmounts, toSantim } from '../amounts';
import { parseSms } from '../parse';
import { identifySender, normalizeSender } from '../senders';
import { FIXTURES } from './fixtures';

const birr = (v: number) => Math.round(v * 100);

describe('parseSms fixtures', () => {
  it.each(FIXTURES.map((f) => [f.name, f] as const))('%s', (_name, f) => {
    const result = parseSms(f.address, f.body);
    if (!f.expect.ok) {
      expect(result).toMatchObject({ ok: false, reason: f.expect.reason });
      return;
    }
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const e = f.expect;
    expect(result.kind).toBe(e.kind);
    expect(result.direction).toBe(e.direction);
    expect(result.amount).toBe(birr(e.amount));
    if (e.fee !== undefined) expect(result.fee).toBe(birr(e.fee));
    if (e.balanceAfter !== undefined) expect(result.balanceAfter).toBe(birr(e.balanceAfter));
    if (e.counterparty !== undefined) expect(result.counterparty).toBe(e.counterparty);
    if (e.reference !== undefined) expect(result.reference).toBe(e.reference);
    if (e.accountMasked !== undefined) expect(result.accountMasked).toBe(e.accountMasked);
  });
});

describe('amounts', () => {
  it('parses separators', () => {
    expect(toSantim('1,240.50')).toBe(124050);
    expect(toSantim('32,000')).toBe(3200000);
  });
  it('tags balance and fee roles', () => {
    const roles = findAmounts('debited with ETB 100.00, S.charge of ETB 0.50. Your Current Balance is ETB 900.00').map((a) => a.role);
    expect(roles).toEqual(['main', 'fee', 'balance']);
  });
});

describe('senders', () => {
  it('normalizes like the Kotlin receiver', () => {
    expect(normalizeSender('C-B-E ')).toBe('cbe');
    expect(normalizeSender('+251 912 345 678')).toBe('912345678');
    expect(normalizeSender('0912345678')).toBe('912345678');
  });
  it('identifies banks', () => {
    expect(identifySender('127').bank).toBe('telebirr');
    expect(identifySender('AwashBank').bank).toBe('awash');
    expect(identifySender('Mom').bank).toBe('other');
  });
});

describe('review fixes', () => {
  it('a debit from a "Salary Account" is not income', () => {
    const r = parseSms('CBE', 'Dear Abebe your Salary Account 1**1234 has been debited with ETB 500.00. Your Current Balance is ETB 2,000.00. Thank you for Banking with CBE!');
    expect(r).toMatchObject({ ok: true, kind: 'purchase', direction: 'debit', amount: 50000 });
  });

  it('a salary credit is still salary', () => {
    const r = parseSms('CBE', 'Dear Abebe your Account 1**1234 has been credited with ETB 15,000.00 Salary. Your Current Balance is ETB 17,000.00.');
    expect(r).toMatchObject({ ok: true, kind: 'salary', direction: 'credit', amount: 1500000 });
  });

  it('"Br" inside a word is not a currency', () => {
    expect(findAmounts('Paid to 7 Brothers Cafe')).toEqual([]);
    expect(findAmounts('Abr 20 items')).toEqual([]);
    expect(findAmounts('paid Br 250.00 and 30 Br.').map((a) => a.value)).toEqual([25000, 3000]);
  });
});
