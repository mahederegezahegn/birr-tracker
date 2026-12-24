/**
 * What the home-screen widgets say at a given size, as plain strings and ratios. Shared by every
 * native widget style and the in-app gallery so they stay in step, and easy to unit-test.
 * No widget shows the monthly amount: the month only decides the colour (see budgetLevel()).
 */
import { formatCompact, formatEtb } from '@/data/money';
import type { Santim } from '@/data/types';

import type { WidgetSnapshot } from './snapshot';

/** Width (dp) from which a widget switches to its wide layout. */
export const WIDE_DP = 250;
/** Height (dp) from which the "Daily budget" widget also lists recent transactions. */
export const TALL_DP = 180;

/** Share of the monthly budget used from which the widget turns amber, and red above this one. */
export const LEVEL_NEAR = 0.6;
export const LEVEL_OVER = 0.85;

/** Coins in a full "Coin stack". */
export const COIN_MAX = 8;

/** App scheme from app.json ("scheme"); a test checks they match. */
export const APP_SCHEME = 'birrtracker';
export const ADD_CASH_URI = `${APP_SCHEME}://add-cash`;
/** Custom click action handled in handler.tsx: redraws the widget. */
export const REFRESH_ACTION = 'REFRESH';

const TEXT = {
  en: {
    title: 'Birr Tracker',
    leftToday: 'Left today',
    overToday: 'Over today',
    spentToday: 'Spent today',
    unitLeft: 'ETB left',
    unitOver: 'ETB over',
    unitSpent: 'ETB spent',
    goal: 'Goal',
    spent: 'Spent',
    autoGoal: 'Auto goal',
    yourGoal: 'Your goal',
    perDay: (v: string) => `Goal ${v} ETB/day`,
    dailyGoal: 'Daily goal',
    week: 'This week',
    recent: 'Recent',
    days: ['S', 'M', 'T', 'W', 'T', 'F', 'S'],
    status: { ok: 'On track', near: 'Careful', over: 'Over pace', none: 'No budget' },
    setGoal: 'Set a daily goal',
    setGoalLong: 'Set a daily goal in the app',
    hidden: 'Hidden · open app',
    nothing: 'No transactions yet',
    addCash: 'Add cash spending',
    refresh: 'Refresh widget',
    open: 'Open Birr Tracker',
  },
  am: {
    title: 'ብር ትራከር',
    leftToday: 'ዛሬ ቀሪ',
    overToday: 'ዛሬ ብልጫ',
    spentToday: 'ዛሬ ወጪ',
    unitLeft: 'ብር ቀሪ',
    unitOver: 'ብር ብልጫ',
    unitSpent: 'ብር ወጪ',
    goal: 'ግብ',
    spent: 'ወጪ',
    autoGoal: 'ራስ-ሰር ግብ',
    yourGoal: 'የእርስዎ ግብ',
    perDay: (v: string) => `ግብ ${v} ብር/ቀን`,
    dailyGoal: 'የቀን ግብ',
    week: 'በዚህ ሳምንት',
    recent: 'ቅርብ ግብይቶች',
    days: ['እ', 'ሰ', 'ማ', 'ረ', 'ሐ', 'ዓ', 'ቅ'],
    status: { ok: 'በመስመር ላይ', near: 'ይጠንቀቁ', over: 'ከፍጥነት በላይ', none: 'በጀት የለም' },
    setGoal: 'የቀን ግብ ያዘጋጁ',
    setGoalLong: 'በመተግበሪያው የቀን ግብ ያዘጋጁ',
    hidden: 'ተደብቋል · መተግበሪያውን ይክፈቱ',
    nothing: 'እስካሁን ግብይት የለም',
    addCash: 'የጥሬ ገንዘብ ወጪ ጨምር',
    refresh: 'ዊጀቱን አድስ',
    open: 'ብር ትራከርን ክፈት',
  },
} as const;

export const MASK = '•••';

/** Today's state (drives the "Left / Over today" wording). */
export type WidgetTone = 'ok' | 'near' | 'over' | 'none';
/** The widget's colour: how much of the monthly budget is used (daily level without one). */
export type BudgetLevel = 'ok' | 'near' | 'over' | 'none';

/**
 * Colour level: green below 60 % of the monthly budget, amber from 60 % to 85 %, red above 85 %
 * (or over). Without a monthly budget the daily goal decides (amber from 80 %, red when over);
 * with neither, 'none' (brand green).
 */
export function budgetLevel(snap: Pick<WidgetSnapshot, 'daily'>): BudgetLevel {
  const d = snap.daily;
  if (!d) return 'none';
  if (d.monthLimit > 0) {
    const used = d.monthSpent / d.monthLimit;
    return used > LEVEL_OVER ? 'over' : used >= LEVEL_NEAR ? 'near' : 'ok';
  }
  return d.level;
}

export type WeekBar = { label: string; ratio: number; over: boolean; today: boolean };

export type WidgetModel = {
  wide: boolean;
  tall: boolean;
  title: string;
  /** Colour level (month based). */
  level: BudgetLevel;
  /** "On track" / "Careful" / "Over pace" / "No budget". */
  status: string;
  /** Small label above the big number: "Left today", "Over today" or "Spent today". */
  label: string;
  tone: WidgetTone;
  /** The big number, e.g. "ETB 1,450" (wide) or "ETB 1.4K" (narrow). */
  headline: string;
  /** The number alone, e.g. "1,450", for the ring and coin centre. */
  short: string;
  /** Unit under `short`: "ETB left" / "ETB over" / "ETB spent". */
  unit: string;
  /** "Goal ETB 500" (null when hidden or no goal). */
  goal: string | null;
  /** "Spent ETB 160" (null when hidden or no goal). */
  spent: string | null;
  /** Narrow layout: goal and spent on one line, e.g. "Goal 500 · Spent 160". */
  goalSpentLine: string | null;
  /** Shown instead of goal/spent: "Set a daily goal" or the privacy note. */
  hint: string | null;
  /** "Auto goal" / "Your goal" (null without a goal). */
  kind: string | null;
  /** Today's spent share of the goal, 0..1 (null without a goal). */
  ratio: number | null;
  /** What is left of today's goal, 0..1 (0 when over; 1 without a goal). */
  leftRatio: number;
  /** Coins still standing in the coin stack, 0..COIN_MAX. */
  coins: number;
  /** Last 7 days; bar ratios are relative to the tallest bar or 1.25 × the goal. */
  week: WeekBar[];
  /** Height of the goal line on the week chart, 0..1 (null without a goal). */
  weekGoal: number | null;
  /** "Goal 2,500 ETB/day", or "Daily goal" when amounts are hidden (null without a goal). */
  weekGoalText: string | null;
  weekTitle: string;
  recentTitle: string;
  /** Tall only. */
  recent: { name: string; amount: string; credit: boolean }[];
  nothing: string;
  a11y: { addCash: string; refresh: string; open: string };
};

/** Whole birr, so the big number never wraps because of santim. */
const roundBirr = (v: Santim) => Math.round(v / 100) * 100;
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
/** "1,450" — whole birr with thousands separators, no currency. */
const plain = (v: Santim) => formatEtb(roundBirr(v)).replace(/^ETB\s*/, '');

export function widgetModel(snap: WidgetSnapshot, width: number, height: number): WidgetModel {
  const t = TEXT[snap.language];
  const wide = width >= WIDE_DP;
  const tall = height >= TALL_DP;
  const hidden = snap.hidden;
  const big = (v: Santim) => (hidden ? MASK : wide ? formatEtb(roundBirr(v)) : `ETB ${formatCompact(v)}`);
  const short = (v: Santim) => (hidden ? MASK : v >= 1_000_000 ? formatCompact(v) : plain(v));
  const small = (v: Santim) => (wide ? formatEtb(roundBirr(v)) : formatCompact(v));
  const d = snap.daily;
  const level = budgetLevel(snap);

  // Week chart
  const goal = d?.allowance ?? 0;
  const top = Math.max(1, goal * 1.25, ...snap.week.map((w) => w.spent));
  const week = snap.week.map((w, i) => ({
    label: t.days[w.day] ?? '',
    ratio: clamp01(w.spent / top),
    over: goal > 0 && w.spent > goal,
    today: i === snap.week.length - 1,
  }));

  const base = {
    wide,
    tall,
    title: t.title,
    level,
    status: t.status[level],
    nothing: t.nothing,
    week,
    weekGoal: goal > 0 ? clamp01(goal / top) : null,
    weekGoalText: goal > 0 ? (hidden ? t.dailyGoal : t.perDay(plain(goal))) : null,
    weekTitle: t.week,
    recentTitle: t.recent,
    a11y: { addCash: t.addCash, refresh: t.refresh, open: t.open },
    recent: tall ? snap.recent.map((r) => ({ name: r.name, amount: hidden ? MASK : `${r.credit ? '+' : '-'}${formatCompact(r.amount)}`, credit: r.credit })) : [],
  };

  if (!d) {
    return {
      ...base,
      label: t.spentToday,
      tone: 'none',
      headline: big(snap.spentToday),
      short: short(snap.spentToday),
      unit: t.unitSpent,
      goal: null,
      spent: null,
      goalSpentLine: null,
      hint: hidden ? t.hidden : wide ? t.setGoalLong : t.setGoal,
      kind: null,
      ratio: null,
      leftRatio: 1,
      coins: COIN_MAX,
    };
  }

  const over = d.remaining < 0;
  const ratio = clamp01(d.ratio);
  const leftRatio = over ? 0 : clamp01(1 - d.ratio);
  return {
    ...base,
    label: over ? t.overToday : t.leftToday,
    tone: d.level,
    headline: big(Math.abs(d.remaining)),
    short: short(Math.abs(d.remaining)),
    unit: over ? t.unitOver : t.unitLeft,
    goal: hidden ? null : `${t.goal} ${small(d.allowance)}`,
    spent: hidden ? null : `${t.spent} ${small(d.spentToday)}`,
    goalSpentLine: hidden ? null : `${t.goal} ${small(d.allowance)} · ${t.spent} ${small(d.spentToday)}`,
    hint: hidden ? t.hidden : null,
    kind: d.custom ? t.yourGoal : t.autoGoal,
    ratio,
    leftRatio,
    coins: Math.ceil(leftRatio * COIN_MAX),
  };
}
