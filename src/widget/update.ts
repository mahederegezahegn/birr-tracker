/** Web / tests: there are no home-screen widgets. The Android build uses update.native.ts. */
import type { WidgetName } from './render';

export const widgetsSupported = false;

/** Android writes widget diagnostics to the SMS debug log; nothing to log here. */
export function widgetLog(_stage: string, _detail?: string) {}

export async function refreshWidgets(): Promise<void> {}

export async function placedWidgetNames(): Promise<WidgetName[]> {
  return [];
}

export async function pinWidget(_name?: WidgetName): Promise<boolean> {
  return false;
}
