import { badgeLabel, smsBadgeCount } from '../badge';
import type { ReviewItem, Transaction } from '../types';

const tx = (id: string, occurredAt: number, source: Transaction['source']): Transaction => ({
  id, accountId: null, direction: 'debit', amount: 100, counterparty: id, categoryId: 'other', occurredAt, isInternalTransfer: false, source,
});
const review = (id: string, receivedAt: number): ReviewItem => ({ id, senderKey: 'cbe', senderLabel: 'CBE', body: '', receivedAt });

describe('smsBadgeCount', () => {
  it('counts only SMS transactions and reviews newer than smsSeenAt', () => {
    const s = {
      transactions: [tx('a', 50, 'sms'), tx('b', 150, 'sms'), tx('c', 200, 'manual'), tx('d', 300, 'sms')],
      reviews: [review('r1', 99), review('r2', 101)],
    };
    expect(smsBadgeCount(s, 100)).toBe(3);
  });

  it('treats an item exactly at smsSeenAt as seen', () => {
    expect(smsBadgeCount({ transactions: [tx('a', 100, 'sms')], reviews: [review('r', 100)] }, 100)).toBe(0);
  });

  it('is zero for empty state', () => {
    expect(smsBadgeCount({ transactions: [], reviews: [] }, 0)).toBe(0);
  });
});

describe('badgeLabel', () => {
  it('hides zero and invalid counts', () => {
    expect(badgeLabel(0)).toBeNull();
    expect(badgeLabel(-3)).toBeNull();
    expect(badgeLabel(NaN)).toBeNull();
  });
  it('caps at 99+', () => {
    expect(badgeLabel(1)).toBe('1');
    expect(badgeLabel(99)).toBe('99');
    expect(badgeLabel(100)).toBe('99+');
  });
});
