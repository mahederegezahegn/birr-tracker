import { Platform } from 'react-native';
import { registerWidgetTaskHandler } from 'react-native-android-widget';

import { widgetTaskHandler } from './handler';

/** Called once from index.ts. Android starts this handler headlessly for widget events. */
export function registerWidgets() {
  if (Platform.OS === 'android') registerWidgetTaskHandler(widgetTaskHandler);
}
