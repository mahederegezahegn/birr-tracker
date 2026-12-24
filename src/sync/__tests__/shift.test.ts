import { checkoutOutcome } from '../shiftRules';
import type { SyncResult } from '../run';

const clean: SyncResult = { sent: 3, duplicates: 1, rejected: [], notSent: 0, error: null };

describe('checkoutOutcome', () => {
  test('clean send lets the shift end', () => {
    expect(checkoutOutcome(clean)).toEqual({ ok: true, sent: 4 });
  });

  test('a network failure keeps the shift open', () => {
    const r = checkoutOutcome({ ...clean, sent: 0, notSent: 5, error: { code: 'SERVER_ERROR' } as never });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toBe('failed');
  });

  test('items left unsent block check-out', () => {
    const r = checkoutOutcome({ ...clean, notSent: 2 });
    expect(r.ok).toBe(false);
  });

  test('rejected items block check-out and are reported as rejected', () => {
    const r = checkoutOutcome({ ...clean, rejected: [{ clientId: 'x', message: 'bad' }] });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toBe('rejected');
  });
});
