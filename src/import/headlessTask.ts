import { actions, ensureLoaded, flushWrites, getState, newId } from '@/data/store';
import { checkBudgetAlerts } from '@/notify/run';
import { scheduleAllNotifications } from '@/notify/schedule';
import { identifySender, normalizeSender } from '@/parsing/senders';
import { refreshWidgets } from '@/widget/update';
import { Sms } from '@modules/sms';

import { emitSmsImported } from './events';
import { planImport } from './pipeline';
import { syncWatchedSenders } from './reconcile';

export type IncomingSmsTaskData = {
  address: string;
  body: string;
  timestamp: number;
  /** True when the sender is not watched yet but the text looks like a bank transaction. */
  detected?: boolean;
};

/**
 * Decides whether an SMS should be imported, adding a newly detected sender on the way.
 * - A sender the user switched off stays off, even if its messages look like transactions.
 * - A detected sender is switched on (and imported) only when its SENDER ID is a recognised
 *   bank/wallet. Anyone can text "I paid 500 birr … Thank you for banking with Hibret", so senders
 *   known only from the message text (or not at all) are added switched OFF, still labelled with
 *   the bank the text names, and nothing is imported until the user turns them on.
 */
export function acceptSender(data: IncomingSmsTaskData): boolean {
  const key = normalizeSender(data.address);
  const existing = getState().senders.find((s) => s.key === key);
  if (existing) return existing.enabled;
  if (!data.detected) return true; // watched natively but missing in state: import anyway
  const id = identifySender(data.address, data.body);
  const known = id.via === 'sender';
  actions.addDetectedSender({
    key,
    address: data.address,
    bank: id.bank,
    name: id.name,
    count: 1,
    lastBody: data.body.slice(0, 160),
    enabled: known,
  });
  return known;
}

/**
 * Runs for every new SMS from a watched sender (or a newly detected bank sender), even when
 * the app is closed: parse → dedupe → save to the encrypted DB → refresh the home-screen widget.
 */
export async function smsImportTask(data: IncomingSmsTaskData): Promise<void> {
  try {
    Sms.debugLog.add(data.detected ? 'task_ran_detected' : 'task_ran', data.address);
    await ensureLoaded();
    const before = getState().senders.length;
    if (!acceptSender(data)) {
      Sms.debugLog.add('sender_disabled', data.address);
      return;
    }
    if (getState().senders.length !== before) syncWatchedSenders();
    const plan = planImport(getState(), [{ address: data.address, body: data.body, timestamp: data.timestamp }], newId);
    actions.applyImport(plan);
    await flushWrites(); // the OS may kill this process right after the task resolves
    Sms.debugLog.add(plan.stats.imported ? 'imported' : plan.stats.review ? 'to_review' : 'skipped', data.address);
    emitSmsImported(data);
    await refreshWidgets();
    // Budget alerts (80% / 100%) for this import, and carry the new numbers into the morning,
    // evening and weekly notifications even if the app stays closed. Not documented to work from
    // headless JS, so it must never break the import (the import is already saved above).
    try {
      if (plan.stats.imported) {
        await checkBudgetAlerts();
        await flushWrites(); // the alerts sent are recorded in settings.tipsSeen
      }
      await scheduleAllNotifications(getState());
    } catch (e) {
      console.warn('[BirrSmsImport] notifications failed', e);
    }
  } catch (e) {
    console.warn('[BirrSmsImport] failed', e);
    try {
      Sms.debugLog.add('task_failed', data.address);
    } catch {
      // ignore
    }
  }
}
