'use no memo';
/**
 * Web gallery: draws the REAL widget components (the same JSX the Android launcher gets) with React
 * Native views, so the web preview can never drift from the home-screen widget. It walks the widget
 * JSX like the library's buildWidgetTree() does and maps each primitive:
 *   FlexWidget → View, TextWidget → Text, SvgWidget → SvgXml, OverlapWidget → stacked Views.
 * Widget buttons are pressable here (`onAction` gets their click actions).
 */
import type { ReactElement, ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View, type TextStyle, type ViewStyle } from 'react-native';
import { SvgXml } from 'react-native-svg';

import { WidgetView, type WidgetName } from './render';
import type { WidgetSnapshot } from './snapshot';
import { gradientRectSvg } from './svg';

export type PreviewAction = (clickAction: string, data?: Record<string, unknown>) => void;

type Primitive = { __name__?: string };
type El = ReactElement<Record<string, unknown>> & { type: unknown };
type WStyle = Record<string, unknown> & {
  width?: number | string;
  height?: number | string;
  flexGap?: number;
  flexGapColor?: string;
  backgroundGradient?: { from: string; to: string; orientation: string };
  rotation?: number;
  adjustsFontSizeToFit?: boolean;
};

const dim = (v: unknown) => (v === 'match_parent' ? '100%' : v === 'wrap_content' ? undefined : (v as number | undefined));

function boxStyle(s: WStyle = {}): ViewStyle {
  const { width, height, flexGap, flexGapColor: _gc, backgroundGradient, rotation, adjustsFontSizeToFit: _a, ...rest } = s;
  return {
    ...(rest as ViewStyle),
    width: dim(width) as ViewStyle['width'],
    height: dim(height) as ViewStyle['height'],
    ...(flexGap ? { gap: flexGap } : null),
    ...(backgroundGradient ? { overflow: 'hidden' } : null),
    ...(rotation ? { transform: [{ rotate: `${rotation}deg` }] } : null),
  };
}

function textStyle(s: WStyle = {}): TextStyle {
  const { color, fontSize, fontWeight, fontStyle, textAlign, letterSpacing, lineHeight, textShadowColor, textShadowRadius, textShadowOffset, ...box } = s;
  return {
    ...boxStyle(box as WStyle),
    color,
    fontSize: (fontSize as number) ?? 12,
    fontWeight,
    fontStyle,
    textAlign,
    letterSpacing,
    lineHeight,
    textShadowColor,
    textShadowRadius,
    textShadowOffset,
  } as TextStyle;
}

function toNative(node: unknown, key: number | string, onAction?: PreviewAction): ReactNode {
  if (node == null || node === false || node === true) return null;
  if (Array.isArray(node)) return node.map((n, i) => toNative(n, `${key}.${i}`, onAction));
  if (typeof node === 'string' || typeof node === 'number') return null;
  let el = node as El;
  // Unwrap our own components down to a library primitive (they are plain functions, no hooks).
  while (el && typeof el.type === 'function' && !(el.type as Primitive).__name__) {
    el = (el.type as (p: unknown) => El)(el.props);
  }
  if (!el) return null;
  const name = (el.type as Primitive).__name__;
  const props = el.props as { style?: WStyle; children?: unknown; clickAction?: string; clickActionData?: Record<string, unknown>; accessibilityLabel?: string; text?: string; maxLines?: number; svg?: string };
  const style = props.style ?? {};
  const kids = ([] as unknown[]).concat(props.children ?? []);

  let out: ReactNode;
  switch (name) {
    case 'TextWidget':
      out = (
        <Text key={key} numberOfLines={props.maxLines} style={textStyle(style)} adjustsFontSizeToFit={!!style.adjustsFontSizeToFit}>
          {props.text}
        </Text>
      );
      break;
    case 'SvgWidget':
      out = (
        <View key={key} style={boxStyle(style)}>
          <SvgXml xml={typeof props.svg === 'string' ? props.svg : null} width="100%" height="100%" />
        </View>
      );
      break;
    case 'FrameLayoutWidget': // OverlapWidget: children stacked at the top-left
      out = (
        <View key={key} style={boxStyle(style)}>
          {kids.map((k, i) =>
            i === 0 ? (
              toNative(k, `${key}.${i}`, onAction)
            ) : (
              <View key={`${key}.${i}`} pointerEvents="box-none" style={[StyleSheet.absoluteFill, { alignItems: 'flex-start' }]}>
                {toNative(k, `${key}.${i}.c`, onAction)}
              </View>
            ),
          )}
        </View>
      );
      break;
    case 'FlexWidget':
    default: {
      const g = style.backgroundGradient;
      out = (
        <View key={key} style={boxStyle(style)}>
          {g ? <SvgXml xml={gradientRectSvg(g.from, g.to, g.orientation)} width="100%" height="100%" style={StyleSheet.absoluteFill} /> : null}
          {kids.map((k, i) => toNative(k, `${key}.${i}`, onAction))}
        </View>
      );
    }
  }

  // Root-level OPEN_APP covers the whole tile; only real buttons get a press target in the gallery.
  const action = props.clickAction;
  if (onAction && action && action !== 'OPEN_APP') {
    return (
      <Pressable key={`p${key}`} accessibilityRole="button" accessibilityLabel={props.accessibilityLabel} onPress={() => onAction(action, props.clickActionData)} style={{ width: dim(style.width) as ViewStyle['width'], height: dim(style.height) as ViewStyle['height'], flex: style.flex as number | undefined }}>
        {out}
      </Pressable>
    );
  }
  return out;
}

export function WidgetStylePreview({ name, snap, width, height, dark, onAction }: { name: WidgetName; snap: WidgetSnapshot; width: number; height: number; dark: boolean; onAction?: PreviewAction }) {
  return <View style={{ width, height }}>{toNative(<WidgetView name={name} snap={snap} width={width} height={height} dark={dark} />, name, onAction)}</View>;
}
