import { Platform } from 'react-native';
import { getWidgetInfo, requestPinWidget, requestWidgetUpdateById, type WidgetInfo } from 'react-native-android-widget';

import { ensureLoaded, getState } from '@/data/store';
import { isSmsAvailable, Sms } from '@modules/sms';

import { renderWidget, WIDGET_NAME, WIDGET_NAMES, type WidgetName } from './render';

const android = Platform.OS === 'android';

/** True where widgets can be placed (the Android build). */
export const widgetsSupported = android;

const lastLogged = new Map<string, number>();
/** The native log keeps only 50 lines: repeat successes at most once a minute so SMS lines stay visible. */
const QUIET_MS = 60_000;

/**
 * Writes a line to the native SMS debug log (shown in the developer "SMS test" screen), so we can
 * see on the phone whether widget updates run. Never throws.
 */
export function widgetLog(stage: string, detail = 'widget') {
  if (!isSmsAvailable) return;
  const now = Date.now();
  if (!stage.endsWith('_failed') && now - (lastLogged.get(stage) ?? 0) < QUIET_MS) return;
  lastLogged.set(stage, now);
  try {
    Sms.debugLog.add(stage, detail);
  } catch {
    // diagnostics only
  }
}

/** Every placed widget of every style. */
async function placedWidgets(): Promise<{ name: WidgetName; info: WidgetInfo }[]> {
  const all = await Promise.all(WIDGET_NAMES.map(async (name) => (await getWidgetInfo(name)).map((info) => ({ name, info }))));
  return all.flat();
}

/**
 * Redraws every placed widget (all styles) from the current state. Never throws.
 *
 * Not the library's requestWidgetUpdate(): it draws inside `forEach(async …)`, so it resolves
 * before anything is drawn and swallows render errors. From the SMS background task the OS may
 * stop the process as soon as the task resolves, so here every widget is drawn before returning.
 */
export async function refreshWidgets(): Promise<void> {
  if (!android) return;
  try {
    const widgets = await placedWidgets();
    if (widgets.length === 0) {
      widgetLog('widget_none');
      return;
    }
    // In a fresh background process the state may not be loaded yet: never draw the empty default.
    await ensureLoaded();
    for (const { name, info } of widgets) {
      await requestWidgetUpdateById({
        widgetName: name,
        widgetId: info.widgetId,
        renderWidget: (fresh) => renderWidget(name, getState(), fresh),
      });
    }
    widgetLog('widget_updated', `${widgets.length} widget${widgets.length === 1 ? '' : 's'}`);
  } catch (e) {
    console.warn('[widget] update failed', e);
    widgetLog('widget_failed', e instanceof Error ? e.message.slice(0, 80) : 'widget');
  }
}

/** Names of the widget styles currently on the home screen. Empty on failure. */
export async function placedWidgetNames(): Promise<WidgetName[]> {
  if (!android) return [];
  try {
    return [...new Set((await placedWidgets()).map((w) => w.name))];
  } catch {
    return [];
  }
}

/** Opens the launcher's "add widget" prompt. Resolves false when the launcher can't pin widgets. */
export async function pinWidget(name: WidgetName = WIDGET_NAME): Promise<boolean> {
  if (!android) return false;
  try {
    return await requestPinWidget({ widgetName: name });
  } catch {
    return false;
  }
}
