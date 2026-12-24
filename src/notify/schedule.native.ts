import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { Platform } from 'react-native';

import type { AppState, Language } from '@/data/types';
import { translate, type StringKey } from '@/i18n';

import { pendingBudgetAlerts, sampleBudgetAlert, type BudgetAlert } from './alerts';
import { morningMessage, nextMorning, type GoalMessage } from './message';
import { eveningMessage, nextAtHour, nextSunday, weeklyMessage } from './summary';

export type NotificationPermission = 'granted' | 'denied' | 'undetermined';
export type TestNotificationKind = 'morning' | 'evening' | 'weekly' | 'alert';

const android = Platform.OS === 'android';
const CHANNEL_ID = 'daily-goal';
const EVENING_CHANNEL = 'daily-summary';
const WEEKLY_CHANNEL = 'weekly-report';
const ALERTS_CHANNEL = 'budget-alerts';
const MORNING_ID = 'morning-goal';

/** True where local notifications work (the Android build). */
export const notificationsSupported = android;

let handlerSet = false;
let channelLanguage: Language | null = null;

/**
 * Notification handler + the app's channels (daily goal, evening summary, weekly report, budget
 * alerts). Idempotent; call again after a language change to rename the channels. Android 13+
 * only shows the permission prompt once a channel exists.
 */
export async function ensureNotificationSetup(language: Language = 'en'): Promise<void> {
  if (!android) return;
  if (!handlerSet) {
    handlerSet = true;
    Notifications.setNotificationHandler({
      handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
    });
  }
  if (channelLanguage === language) return;
  const channels: [string, StringKey, AndroidImportance][] = [
    [CHANNEL_ID, 'notifChannelName', AndroidImportance.DEFAULT],
    [EVENING_CHANNEL, 'eveningChannelName', AndroidImportance.DEFAULT],
    [WEEKLY_CHANNEL, 'weeklyChannelName', AndroidImportance.DEFAULT],
    [ALERTS_CHANNEL, 'alertChannelName', AndroidImportance.HIGH],
  ];
  for (const [id, name, importance] of channels) {
    await Notifications.setNotificationChannelAsync(id, { name: translate(language, name), importance, lightColor: '#00381B' });
  }
  channelLanguage = language;
}

export async function getNotificationPermission(): Promise<NotificationPermission> {
  if (!android) return 'denied';
  try {
    const p = await Notifications.getPermissionsAsync();
    if (p.granted) return 'granted';
    return p.status === 'undetermined' ? 'undetermined' : 'denied';
  } catch {
    return 'denied';
  }
}

/** Shows the system prompt when Android still allows asking. Resolves true when granted. */
export async function requestNotificationPermission(): Promise<boolean> {
  if (!android) return false;
  try {
    await ensureNotificationSetup(channelLanguage ?? 'en');
    const current = await Notifications.getPermissionsAsync();
    if (current.granted) return true;
    if (!current.canAskAgain) return false;
    const next = await Notifications.requestPermissionsAsync();
    return next.granted;
  } catch (e) {
    console.warn('[notify] permission request failed', e);
    return false;
  }
}

const DAY_MS = 24 * 60 * 60 * 1000;
const WEEK_MS = 7 * DAY_MS;

/** A notification series: a fixed set of ids that are always replaced together. */
type Series = { name: string; ids: string[]; channel: string; legacyIds?: string[] };
type Planned = { at: number; message: GoalMessage };

/**
 * A week of mornings (and evenings) is scheduled, so the reminder keeps coming even on days when
 * the app is not opened and no bank SMS arrives (nothing would re-schedule a single one-shot
 * notification). Only the first carries amounts; later ones would be stale by then, so they use
 * the same wording without numbers. Every reschedule replaces the whole series.
 */
const DAYS_AHEAD = 7;
const MORNING: Series = {
  name: 'morning',
  ids: Array.from({ length: DAYS_AHEAD }, (_, i) => `${MORNING_ID}-${i}`),
  channel: CHANNEL_ID,
  // MORNING_ID itself was used by an earlier build; cancel it too.
  legacyIds: [MORNING_ID],
};
const EVENING: Series = { name: 'evening', ids: Array.from({ length: DAYS_AHEAD }, (_, i) => `evening-summary-${i}`), channel: EVENING_CHANNEL };
const WEEKLY: Series = { name: 'weekly', ids: ['weekly-report-0', 'weekly-report-1'], channel: WEEKLY_CHANNEL };

/** What is currently scheduled per series (times + text), so unchanged data does not re-schedule. */
const scheduledKeys = new Map<string, string>();

async function cancelSeries(series: Series) {
  await Promise.all([...(series.legacyIds ?? []), ...series.ids].map((id) => Notifications.cancelScheduledNotificationAsync(id)));
}

/** Replaces a series with `plan` (null = switched off: cancel it). Cheap when nothing changed. Never throws. */
async function scheduleSeries(series: Series, language: Language, plan: Planned[] | null): Promise<void> {
  try {
    if (!plan) {
      if (scheduledKeys.get(series.name) !== 'off') await cancelSeries(series);
      scheduledKeys.set(series.name, 'off');
      return;
    }
    const key = plan.map((p) => `${p.at}|${p.message.title}|${p.message.body}`).join('\n');
    if (key === scheduledKeys.get(series.name)) return;
    await ensureNotificationSetup(language);
    // Re-using an identifier is not documented to replace the old one, so cancel first.
    await cancelSeries(series);
    for (let i = 0; i < plan.length && i < series.ids.length; i++) {
      const { at, message } = plan[i];
      await Notifications.scheduleNotificationAsync({
        identifier: series.ids[i],
        content: { title: message.title, body: message.body, data: message.data },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: at, channelId: series.channel },
      });
    }
    scheduledKeys.set(series.name, key);
  } catch (e) {
    scheduledKeys.delete(series.name);
    console.warn(`[notify] ${series.name} schedule failed`, e);
  }
}

/** Same wording, without amounts (for notifications further ahead than the next one). */
const withoutAmounts = (state: AppState): AppState => ({ ...state, settings: { ...state.settings, hideWidgetSpending: true } });

/** `count` daily times at `hour`:00, starting with the next one (stepped by calendar day, robust to clock changes). */
function dailyTimes(hour: number, count: number): number[] {
  const first = nextAtHour(Date.now(), hour);
  return Array.from({ length: count }, (_, i) => nextAtHour(first + i * DAY_MS - 60_000, hour));
}

const eveningHourOf = (state: AppState) => state.settings.eveningHour ?? 20;

/**
 * (Re)schedules the coming mornings with the latest goal. The text depends on the data, so this
 * runs after every data change; it is cheap when nothing changed. Never throws.
 */
export async function scheduleMorningGoal(state: AppState): Promise<void> {
  if (!android) return;
  const s = state.settings;
  const generic = withoutAmounts(state);
  const plan = s.morningReminder
    ? dailyTimes(s.reminderHour, DAYS_AHEAD).map((at, i) => ({ at, message: morningMessage(i === 0 ? state : generic, at) }))
    : null;
  await scheduleSeries(MORNING, s.language, plan);
}

/** (Re)schedules the coming evening summaries (the next one with today's data). Never throws. */
export async function scheduleEveningSummary(state: AppState): Promise<void> {
  if (!android) return;
  const s = state.settings;
  const generic = withoutAmounts(state);
  const plan = s.eveningSummary
    ? dailyTimes(eveningHourOf(state), DAYS_AHEAD).map((at, i) => ({ at, message: eveningMessage(i === 0 ? state : generic, at) }))
    : null;
  await scheduleSeries(EVENING, s.language, plan);
}

/** (Re)schedules the next two Sunday reports (the first with this week's data). Never throws. */
export async function scheduleWeeklyReport(state: AppState): Promise<void> {
  if (!android) return;
  const s = state.settings;
  let plan: Planned[] | null = null;
  if (s.weeklyReport) {
    const hour = eveningHourOf(state);
    const first = nextSunday(Date.now(), hour);
    const second = nextSunday(first + WEEK_MS - DAY_MS, hour);
    plan = [
      { at: first, message: weeklyMessage(state, first) },
      { at: second, message: weeklyMessage(withoutAmounts(state), second) },
    ];
  }
  await scheduleSeries(WEEKLY, s.language, plan);
}

/** Every scheduled notification type (morning, evening, weekly). Never throws. */
export async function scheduleAllNotifications(state: AppState): Promise<void> {
  await scheduleMorningGoal(state);
  await scheduleEveningSummary(state);
  await scheduleWeeklyReport(state);
}

/** Cancels every scheduled morning notification. Never throws. */
export async function cancelMorningGoal(): Promise<void> {
  if (!android) return;
  try {
    await cancelSeries(MORNING);
  } catch (e) {
    console.warn('[notify] cancel failed', e);
  }
  scheduledKeys.delete(MORNING.name);
}

/** Cancels every scheduled notification of the app (e.g. when all data is wiped). Never throws. */
export async function cancelAllNotifications(): Promise<void> {
  if (!android) return;
  try {
    await Notifications.cancelAllScheduledNotificationsAsync();
  } catch (e) {
    console.warn('[notify] cancel all failed', e);
  }
  scheduledKeys.clear();
}

async function present(message: GoalMessage, channelId: string) {
  await Notifications.scheduleNotificationAsync({
    content: { title: message.title, body: message.body, data: message.data },
    trigger: { channelId },
  });
}

/**
 * Shows the budget alerts that are due (80% / 100%, once per budget per month) right away.
 * Resolves the alerts that were shown (the caller records them in the CURRENT tipsSeen with
 * markAlertsSent; `state` may be stale after the awaits here), or null when none. Never throws.
 */
export async function sendBudgetAlerts(state: AppState): Promise<BudgetAlert[] | null> {
  if (!android) return null;
  const sent: BudgetAlert[] = [];
  try {
    const due = pendingBudgetAlerts(state);
    if (due.length === 0) return null;
    if ((await getNotificationPermission()) !== 'granted') return null;
    await ensureNotificationSetup(state.settings.language);
    for (const alert of due) {
      await present(alert, ALERTS_CHANNEL);
      sent.push(alert);
    }
  } catch (e) {
    console.warn('[notify] budget alerts failed', e);
  }
  return sent.length > 0 ? sent : null;
}

/** Shows a sample of one notification type right away. Resolves false when it could not be shown. */
export async function sendTestNotification(state: AppState, kind: TestNotificationKind = 'morning'): Promise<boolean> {
  if (!android) return false;
  try {
    await ensureNotificationSetup(state.settings.language);
    if ((await getNotificationPermission()) !== 'granted') return false;
    const now = Date.now();
    if (kind === 'evening') await present(eveningMessage(state, now), EVENING_CHANNEL);
    else if (kind === 'weekly') await present(weeklyMessage(state, now), WEEKLY_CHANNEL);
    else if (kind === 'alert') await present(sampleBudgetAlert(state, now), ALERTS_CHANNEL);
    else await present(morningMessage(state, nextMorning(now, state.settings.reminderHour)), CHANNEL_ID);
    return true;
  } catch (e) {
    console.warn('[notify] test failed', e);
    return false;
  }
}

function urlOf(response: Notifications.NotificationResponse | null): string | null {
  const url = response?.notification.request.content.data?.url;
  return typeof url === 'string' && url.startsWith('/') ? url : null;
}

/** Calls `onUrl` when the user taps one of our notifications. Returns an unsubscribe function. */
export function addNotificationTapListener(onUrl: (url: string) => void): () => void {
  if (!android) return () => {};
  const sub = Notifications.addNotificationResponseReceivedListener((r) => {
    const url = urlOf(r);
    if (url) onUrl(url);
  });
  return () => sub.remove();
}

/** The URL of the notification that launched the app (cold start), once; null otherwise. */
export async function takeLaunchNotificationUrl(): Promise<string | null> {
  if (!android) return null;
  try {
    const response = await Notifications.getLastNotificationResponseAsync();
    if (!response) return null;
    await Notifications.clearLastNotificationResponseAsync();
    return urlOf(response);
  } catch {
    return null;
  }
}
