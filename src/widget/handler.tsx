import type { WidgetTaskHandlerProps } from 'react-native-android-widget';

import { ensureLoaded, getState } from '@/data/store';

import { REFRESH_ACTION } from './model';
import { isWidgetName, renderWidget } from './render';
import { widgetLog } from './update';

/**
 * Runs headlessly when a widget is added, resized, its 30-minute update fires (that periodic update
 * is what resets "today" after midnight without opening the app), or its refresh button is tapped.
 * "OPEN_APP" (the tile / amount) and "OPEN_URI" (the "+" → add-cash screen) are handled natively.
 */
export async function widgetTaskHandler(props: WidgetTaskHandlerProps): Promise<void> {
  const name = props.widgetInfo.widgetName;
  if (!isWidgetName(name)) return;
  if (props.widgetAction === 'WIDGET_DELETED') return;
  if (props.widgetAction === 'WIDGET_CLICK' && props.clickAction !== REFRESH_ACTION) return;
  const stage = props.widgetAction === 'WIDGET_CLICK' ? 'refresh' : props.widgetAction.replace('WIDGET_', '').toLowerCase();
  widgetLog(`widget_handler_${stage}`, `${name} ${props.widgetInfo.width}x${props.widgetInfo.height}`);
  try {
    await ensureLoaded();
    props.renderWidget(renderWidget(name, getState(), props.widgetInfo));
  } catch (e) {
    console.warn('[widget] render failed', e);
    widgetLog('widget_failed', e instanceof Error ? e.message.slice(0, 80) : 'handler');
  }
}
