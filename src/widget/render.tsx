'use no memo';
import type { JSX } from 'react';

import type { AppState } from '@/data/types';

import { DailyBudgetWidget } from './DailyBudgetWidget';
import { buildWidgetSnapshot, type WidgetSnapshot } from './snapshot';
import { CategoryWidget, OverviewWidget, SmsFeedWidget, WeeklyPaceWidget } from './RichWidgets';
import { CoinsWidget, CompactWidget, RingWidget } from './StyleWidgets';

type WidgetComponent = (props: { snap: WidgetSnapshot; width: number; height: number; dark: boolean }) => JSX.Element;

/**
 * Every widget style, keyed by the name registered in app.json (react-native-android-widget plugin).
 * Order = gallery order. 'DailyBudget' must keep its name: widgets already placed use it.
 */
export const WIDGETS = {
  Overview: OverviewWidget,
  DailyRing: RingWidget,
  CompactBudget: CompactWidget,
  CoinStack: CoinsWidget,
  WeeklyPace: WeeklyPaceWidget,
  CategoryBreakdown: CategoryWidget,
  SmsFeed: SmsFeedWidget,
  DailyBudget: DailyBudgetWidget,
} satisfies Record<string, WidgetComponent>;

export type WidgetName = keyof typeof WIDGETS;
export const WIDGET_NAMES = Object.keys(WIDGETS) as WidgetName[];
/** The original widget's name. */
export const WIDGET_NAME: WidgetName = 'DailyBudget';

export function isWidgetName(name: string): name is WidgetName {
  return Object.prototype.hasOwnProperty.call(WIDGETS, name);
}

export function WidgetView({ name, ...props }: { name: WidgetName; snap: WidgetSnapshot; width: number; height: number; dark: boolean }) {
  const Widget = WIDGETS[name];
  return <Widget {...props} />;
}

type Representation = JSX.Element | { light: JSX.Element; dark: JSX.Element };

/** Light + dark versions follow the phone's theme, unless the user forced one in the app. */
export function renderWidget(name: WidgetName, state: AppState, info: { width: number; height: number }): Representation {
  const snap = buildWidgetSnapshot(state);
  const Widget = WIDGETS[name];
  const view = (dark: boolean) => <Widget snap={snap} width={info.width} height={info.height} dark={dark} />;
  const pref = state.settings.theme;
  if (pref === 'light') return view(false);
  if (pref === 'dark' || pref === 'amoled') return view(true);
  return { light: view(false), dark: view(true) };
}

/** The original "Daily budget" widget. */
export function renderDailyWidget(state: AppState, info: { width: number; height: number }) {
  return renderWidget('DailyBudget', state, info);
}
