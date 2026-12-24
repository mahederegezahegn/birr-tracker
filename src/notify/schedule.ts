/**
 * Web / tests: no local notifications. The Android build uses schedule.native.ts, which has the
 * same exports.
 */
import type { AppState } from '@/data/types';

import type { BudgetAlert } from './alerts';

export type NotificationPermission = 'granted' | 'denied' | 'undetermined';
export type TestNotificationKind = 'morning' | 'evening' | 'weekly' | 'alert';

/** True where local notifications work (the Android build). */
export const notificationsSupported = false;

export async function ensureNotificationSetup(_language?: AppState['settings']['language']): Promise<void> {}

export async function getNotificationPermission(): Promise<NotificationPermission> {
  return 'denied';
}

export async function requestNotificationPermission(): Promise<boolean> {
  return false;
}

export async function scheduleMorningGoal(_state: AppState): Promise<void> {}

/** (Re)schedules the coming evening summaries. */
export async function scheduleEveningSummary(_state: AppState): Promise<void> {}

/** (Re)schedules the next two Sunday reports. */
export async function scheduleWeeklyReport(_state: AppState): Promise<void> {}

/** Every scheduled notification type (morning, evening, weekly). */
export async function scheduleAllNotifications(_state: AppState): Promise<void> {}

/** Cancels every scheduled morning notification. */
export async function cancelMorningGoal(): Promise<void> {}

/** Cancels every scheduled notification of the app (e.g. when all data is wiped). */
export async function cancelAllNotifications(): Promise<void> {}

/** Shows the budget alerts that are due. Resolves the new `tipsSeen` to save, or null. */
export async function sendBudgetAlerts(_state: AppState): Promise<BudgetAlert[] | null> {
  return null;
}

export async function sendTestNotification(_state: AppState, _kind?: TestNotificationKind): Promise<boolean> {
  return false;
}

/** Calls `onUrl` when the user taps one of our notifications. Returns an unsubscribe function. */
export function addNotificationTapListener(_onUrl: (url: string) => void): () => void {
  return () => {};
}

/** The URL of the notification that launched the app (cold start), once; null otherwise. */
export async function takeLaunchNotificationUrl(): Promise<string | null> {
  return null;
}
