'use no memo';
/** Pieces shared by every widget style. Widget primitives only (no RN views, no hooks, no Fragments). */
import type { ReactNode } from 'react';

import { ADD_CASH_URI, REFRESH_ACTION, type WidgetModel } from './model';
import { FlexWidget, SvgWidget, TextWidget } from './primitives';
import { barSvg, iconSvg } from './svg';
import type { WidgetPalette } from './theme';

export const PAD = 12;

/** The tile: tinted gradient, rounded, tap anywhere opens the app. */
export function Shell({ p, m, children, center, pad = PAD }: { p: WidgetPalette; m: WidgetModel; children: ReactNode; center?: boolean; pad?: number }) {
  return (
    <FlexWidget
      clickAction="OPEN_APP"
      accessibilityLabel={m.a11y.open}
      style={{
        width: 'match_parent',
        height: 'match_parent',
        borderRadius: 24,
        padding: pad,
        backgroundColor: p.bg,
        backgroundGradient: { from: p.bg, to: p.bg2, orientation: 'TL_BR' },
        flexDirection: 'column',
        justifyContent: center ? 'center' : 'space-between',
        alignItems: center ? 'center' : 'flex-start',
      }}>
      {children}
    </FlexWidget>
  );
}

/** Round button: "+" opens the add-cash screen, refresh redraws the widget. */
export function ActionButton({ kind, p, m, size = 26 }: { kind: 'add' | 'refresh'; p: WidgetPalette; m: WidgetModel; size?: number }) {
  const add = kind === 'add';
  const icon = Math.round(size * 0.62);
  return (
    <FlexWidget
      clickAction={add ? 'OPEN_URI' : REFRESH_ACTION}
      clickActionData={add ? { uri: ADD_CASH_URI } : undefined}
      accessibilityLabel={add ? m.a11y.addCash : m.a11y.refresh}
      style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: add ? p.accent : p.chip, alignItems: 'center', justifyContent: 'center' }}>
      <SvgWidget svg={iconSvg(kind, add ? p.accentText : p.text, icon)} style={{ width: icon, height: icon }} />
    </FlexWidget>
  );
}

/** Lime "+ Cash" pill: opens the add-cash screen. */
export function CashButton({ p, m, label, height = 28 }: { p: WidgetPalette; m: WidgetModel; label: string; height?: number }) {
  const icon = Math.round(height * 0.5);
  return (
    <FlexWidget
      clickAction="OPEN_URI"
      clickActionData={{ uri: ADD_CASH_URI }}
      accessibilityLabel={m.a11y.addCash}
      style={{ height, borderRadius: height / 2, backgroundColor: p.accent, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', flexGap: 4 }}>
      <SvgWidget svg={iconSvg('add', p.accentText, icon)} style={{ width: icon, height: icon }} />
      <TextWidget text={label} style={{ fontSize: 12, color: p.accentText, fontWeight: 'bold' }} maxLines={1} />
    </FlexWidget>
  );
}

/** "● On track" pill. */
export function StatusChip({ p, m, size = 11 }: { p: WidgetPalette; m: WidgetModel; size?: number }) {
  return (
    <FlexWidget style={{ flexDirection: 'row', alignItems: 'center', flexGap: 5, backgroundColor: p.chip, borderRadius: 10, paddingHorizontal: 8, paddingVertical: 3 }}>
      <FlexWidget style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: p.accent }} />
      <TextWidget text={m.status} style={{ fontSize: size, color: p.text, fontWeight: '600' }} maxLines={1} />
    </FlexWidget>
  );
}

export function Bar({ p, width, ratio, height = 8 }: { p: WidgetPalette; width: number; ratio: number; height?: number }) {
  const w = Math.max(20, Math.round(width));
  return <SvgWidget svg={barSvg({ width: w, height, ratio, accent: p.accent, accentDeep: p.accentDeep, track: p.track })} style={{ width: w, height }} />;
}

/** Headline colour: warns when today is over even if the month is fine. */
export function headlineColor(p: WidgetPalette, m: WidgetModel) {
  return m.tone === 'over' ? p.alert : p.text;
}
