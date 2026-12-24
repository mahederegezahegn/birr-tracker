/**
 * Reconcile scan: reads the phone's SMS inbox for the enabled senders and imports anything
 * not seen yet. Runs on launch, when the app returns to the foreground, from Settings, and
 * at the end of onboarding. Dedupe makes it safe to run any number of times.
 */
import { actions, ensureLoaded, getState, newId } from '@/data/store';
import type { Sender } from '@/data/types';
import { identifySender, looksLikeBankSender } from '@/parsing/senders';
import { hasSmsPermissions } from '@/sms/permissions';
import { isSmsAvailable, Sms } from '@modules/sms';

import { planImport, type ImportPlan, type RawMessage } from './pipeline';

/** Re-read this much before the last scan, in case SMS arrived out of order. */
const OVERLAP_MS = 2 * 60 * 60 * 1000;

let running: Promise<ImportPlan['stats'] | null> | null = null;

export function syncWatchedSenders() {
  if (!isSmsAvailable) return;
  Sms.setWatchedSenders(getState().senders.filter((s) => s.enabled).map((s) => s.address));
}

/**
 * Bank-looking senders found in the inbox, known banks first. Only senders whose id is a known
 * bank start switched on; a bank named only in the text is shown but left for the user to confirm.
 */
export async function discoverSenders(): Promise<Sender[]> {
  const found = await Sms.listSenders(5000);
  return found
    .filter((s) => looksLikeBankSender(s.address, s.lastBody))
    .map((s) => {
      const id = identifySender(s.address, s.lastBody);
      return { key: s.key, address: s.address, bank: id.bank, name: id.name, count: s.count, lastBody: s.lastBody, enabled: id.via === 'sender' };
    })
    .sort((a, b) => Number(b.bank !== 'other') - Number(a.bank !== 'other') || b.count - a.count);
}

export function reconcile(opts: { full?: boolean } = {}): Promise<ImportPlan['stats'] | null> {
  running ??= (async () => {
    try {
      if (!isSmsAvailable || !(await hasSmsPermissions())) return null;
      await ensureLoaded();
      const enabled = getState().senders.filter((s) => s.enabled);
      if (enabled.length === 0) return null;
      const since = opts.full ? 0 : Math.max(0, Math.min(...enabled.map((s) => s.lastScannedAt ?? 0)) - OVERLAP_MS);
      const inbox = await Sms.readInbox(
        enabled.map((s) => s.address),
        since,
        20000
      );
      const messages: RawMessage[] = inbox.map((m) => ({ address: m.address, body: m.body, timestamp: m.timestamp }));
      const plan = planImport(getState(), messages, newId);
      actions.applyImport(plan);
      return plan.stats;
    } finally {
      running = null;
    }
  })();
  return running;
}
