import { actions, getState } from '@/data/store';

import { markAlertsSent } from './alerts';
import { sendBudgetAlerts } from './schedule';

let chain: Promise<void> = Promise.resolve();

/**
 * Sends the budget alerts that are due and records them in settings.tipsSeen, so each fires once
 * per budget per threshold per month. Runs one at a time (the app and the SMS task can both call
 * it), always against the latest state. Never throws.
 */
export function checkBudgetAlerts(): Promise<void> {
  chain = chain.then(async () => {
    try {
      const sent = await sendBudgetAlerts(getState());
      // Merge into tipsSeen as it is NOW: other tips may have been saved while notifications showed.
      if (sent) actions.updateSettings({ tipsSeen: markAlertsSent(getState().settings.tipsSeen, sent) });
    } catch (e) {
      console.warn('[notify] budget alert check failed', e);
    }
  });
  return chain;
}
