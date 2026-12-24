import { createEmptyState } from '@/data/initial';
import type { AppState, Sender } from '@/data/types';

const mockState: { current: AppState } = { current: createEmptyState() };
jest.mock('@/data/store', () => ({
  getState: () => mockState.current,
  actions: {
    addDetectedSender: (s: Sender) => {
      mockState.current = { ...mockState.current, senders: [...mockState.current.senders, s] };
    },
  },
  ensureLoaded: jest.fn(),
  flushWrites: jest.fn(),
  newId: (p: string) => p,
}));
jest.mock('@/notify/run', () => ({ checkBudgetAlerts: jest.fn() }));
jest.mock('@/notify/schedule', () => ({ scheduleAllNotifications: jest.fn() }));
jest.mock('@/widget/update', () => ({ refreshWidgets: jest.fn() }));
jest.mock('@/sms/permissions', () => ({ hasSmsPermissions: jest.fn() }));
const mockListSenders = jest.fn();
jest.mock('@modules/sms', () => ({
  isSmsAvailable: true,
  Sms: { listSenders: (n: number) => mockListSenders(n), setWatchedSenders: jest.fn(), debugLog: { add: jest.fn() } },
}));

/* eslint-disable import/first */
import { acceptSender } from '../headlessTask';
import { discoverSenders } from '../reconcile';
/* eslint-enable import/first */

const SPOOF = 'Your account ****9988 has been debited with ETB 400.00. Current Balance: ETB 600.00. Thank you for banking with Hibret Bank.';

describe('detected senders: only sender-id matches are trusted', () => {
  beforeEach(() => {
    mockState.current = createEmptyState();
    mockState.current = { ...mockState.current, senders: [] };
  });

  it('a bank named only in the body is labelled but added disabled, and not imported', () => {
    expect(acceptSender({ address: '8456', body: SPOOF, timestamp: 1, detected: true })).toBe(false);
    expect(mockState.current.senders[0]).toMatchObject({ key: '8456', bank: 'hibret', enabled: false });
  });

  it('a known sender id is added enabled and imported', () => {
    expect(acceptSender({ address: 'HibretBank', body: SPOOF, timestamp: 1, detected: true })).toBe(true);
    expect(mockState.current.senders[0]).toMatchObject({ bank: 'hibret', enabled: true });
  });

  it('discoverSenders pre-enables only sender-id matches', async () => {
    mockListSenders.mockResolvedValue([
      { key: '8456', address: '8456', count: 3, lastBody: SPOOF },
      { key: 'hibretbank', address: 'HibretBank', count: 2, lastBody: SPOOF },
    ]);
    const found = await discoverSenders();
    expect(found.find((s) => s.key === '8456')).toMatchObject({ bank: 'hibret', enabled: false });
    expect(found.find((s) => s.key === 'hibretbank')).toMatchObject({ bank: 'hibret', enabled: true });
  });
});
