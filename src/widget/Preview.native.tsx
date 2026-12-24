import { WidgetPreview } from 'react-native-android-widget';

import { WidgetView, type WidgetName } from './render';
import type { WidgetSnapshot } from './snapshot';

export type PreviewAction = (clickAction: string, data?: Record<string, unknown>) => void;

/**
 * Android: the library renders the real native widget into an image, exactly as on the home screen.
 * Its buttons work in the preview too (`onAction` gets the widget's click actions).
 */
export function WidgetStylePreview({ name, snap, width, height, dark, onAction }: { name: WidgetName; snap: WidgetSnapshot; width: number; height: number; dark: boolean; onAction?: PreviewAction }) {
  return (
    <WidgetPreview
      width={width}
      height={height}
      onClick={onAction ? ({ clickAction, clickActionData }) => onAction(clickAction, clickActionData) : undefined}
      renderWidget={() => <WidgetView name={name} snap={snap} width={width} height={height} dark={dark} />}
    />
  );
}
