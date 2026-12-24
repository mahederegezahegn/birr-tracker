// Not exported from the package root; this is the same function the native renderer uses.
import { buildWidgetTree, type WidgetTree } from 'react-native-android-widget/src/api/build-widget-tree';

import { dayKey } from '@/data/selectors';
import { createEmptyState } from '@/data/initial';
import type { AppState, Settings, Transaction } from '@/data/types';

import appJson from '../../../app.json';
import { ADD_CASH_URI, APP_SCHEME, budgetLevel, COIN_MAX, LEVEL_NEAR, LEVEL_OVER, REFRESH_ACTION, widgetModel } from '../model';
import type * as WebPreview from '../Preview';
import { isWidgetName, renderDailyWidget, renderWidget, WIDGET_NAMES, WidgetView, type WidgetName } from '../render';
import { clockTime, detailModel } from '../detail';
import { buildWidgetSnapshot, goalStreak, type WidgetSnapshot } from '../snapshot';
import { widgetPalette } from '../theme';

const NOW = new Date(2026, 11, 10, 15, 0).getTime();
const SIZES = {
  tiny: [110, 50],
  narrow: [180, 110],
  square: [170, 170],
  wide: [320, 120],
  tall: [320, 260],
} as const;

function tx(id: string, hour: number, birr: number, direction: Transaction['direction'] = 'debit', day = 10): Transaction {
  return { id, accountId: null, direction, amount: birr * 100, counterparty: `Shop ${id}`, categoryId: 'other', occurredAt: new Date(2026, 11, day, hour).getTime(), isInternalTransfer: false, source: 'manual' };
}

/** Monthly budget ETB 2,200 → automatic goal ETB 100 today; ETB 60 spent today (month 60 / 2,200 → green). */
function state(patch: Partial<AppState> = {}, settings: Partial<Settings> = {}): AppState {
  const s = createEmptyState();
  return { ...s, budgets: [{ id: 'b', categoryId: null, limit: 220000 }], transactions: [tx('a', 9, 60), tx('b', 8, 500, 'credit')], ...patch, settings: { ...s.settings, ...settings } };
}

/**
 * Accounts and today's SMS / cash spending: Tomoca Coffee ETB 60 by CBE SMS at 9:00 (dining),
 * a taxi ETB 30 in cash at 10:00 (transport). Goal ETB 100 → 10 left, 90 % used.
 */
function richState(patch: Partial<AppState> = {}, settings: Partial<Settings> = {}): AppState {
  const accounts: AppState['accounts'] = [
    { id: 'acc-cbe', bank: 'cbe', label: 'CBE', masked: '1', balance: 65000, balanceAt: NOW },
    { id: 'acc-tb', bank: 'telebirr', label: 'telebirr', masked: '2', balance: 40000, balanceAt: NOW },
    { id: 'acc-sv', bank: 'other', label: 'Savings', masked: '3', balance: 10000, balanceAt: NOW },
  ];
  const transactions: Transaction[] = [
    { ...tx('t', 10, 30), counterparty: 'Taxi', categoryId: 'transport' },
    { ...tx('c', 9, 60), counterparty: 'Tomoca Coffee', categoryId: 'dining', accountId: 'acc-cbe', source: 'sms' },
  ];
  return state({ accounts, transactions, ...patch }, settings);
}

/** All text shown by a widget tree, in order. */
function texts(tree: WidgetTree): string[] {
  const own = tree.type === 'TextWidget' ? [(tree.props as { text: string }).text] : [];
  return [...own, ...(tree.children ?? []).flatMap(texts)];
}

/** Every node of a tree. */
function nodes(tree: WidgetTree): WidgetTree[] {
  return [tree, ...(tree.children ?? []).flatMap(nodes)];
}

function tree(name: WidgetName, s: AppState, [w, h]: readonly [number, number], dark = false) {
  return buildWidgetTree(<WidgetView name={name} snap={buildWidgetSnapshot(s, NOW)} width={w} height={h} dark={dark} />);
}

function shown(name: WidgetName, s: AppState, size: readonly [number, number], dark = false) {
  return texts(tree(name, s, size, dark)).join(' | ');
}

/** A snapshot with a hand-made daily budget, for the colour thresholds. */
function snapWith(daily: Partial<NonNullable<WidgetSnapshot['daily']>> | null): WidgetSnapshot {
  const base = buildWidgetSnapshot(state(), NOW);
  return { ...base, daily: daily && base.daily ? { ...base.daily, ...daily } : null };
}

describe('buildWidgetSnapshot', () => {
  it('collects today, the daily goal, the week and the latest transactions', () => {
    const s = state({ transactions: [tx('a', 9, 60), tx('b', 8, 500, 'credit'), tx('c', 12, 80, 'debit', 8), tx('d', 12, 999, 'debit', 3)] });
    const snap = buildWidgetSnapshot(s, NOW);
    expect(snap.spentToday).toBe(6000);
    expect(snap.daily?.allowance).toBe(Math.floor((220000 - 107900) / 22 / 100) * 100); // what's left of the month over 22 days, whole birr
    expect(snap.week).toHaveLength(7);
    expect(snap.week[6]).toEqual({ day: new Date(NOW).getDay(), spent: 6000 });
    expect(snap.week[4].spent).toBe(8000); // Dec 8
    expect(snap.week.reduce((a, w) => a + w.spent, 0)).toBe(14000); // Dec 3 is outside the week; credits don't count
    expect(snap.recent.map((r) => r.credit)).toEqual([false, true, false]);
  });

  it('shows amounts by default (hideWidgetSpending is off)', () => {
    expect(createEmptyState().settings.hideWidgetSpending).toBe(false);
    expect(buildWidgetSnapshot(state(), NOW).hidden).toBe(false);
    expect(buildWidgetSnapshot(state({}, { hideWidgetSpending: true }), NOW).hidden).toBe(true);
  });
});

describe('budgetLevel (widget colour)', () => {
  it.each([
    [0, 'ok'],
    [0.59, 'ok'],
    [LEVEL_NEAR, 'near'],
    [0.85, 'near'],
    [0.86, 'over'],
    [1.2, 'over'],
  ] as const)('month %p used → %s', (used, level) => {
    expect(budgetLevel(snapWith({ monthLimit: 100000, monthSpent: Math.round(used * 100000), level: 'ok' }))).toBe(level);
  });

  it('uses 60 % and 85 % as thresholds', () => {
    expect([LEVEL_NEAR, LEVEL_OVER]).toEqual([0.6, 0.85]);
  });

  it('follows the month, not today, when there is a monthly budget', () => {
    expect(budgetLevel(snapWith({ monthLimit: 100000, monthSpent: 10000, level: 'over' }))).toBe('ok');
  });

  it('falls back to the daily level without a monthly budget, and to none without any goal', () => {
    expect(budgetLevel(snapWith({ monthLimit: 0, level: 'near' }))).toBe('near');
    expect(budgetLevel(snapWith({ monthLimit: 0, level: 'over' }))).toBe('over');
    expect(budgetLevel(snapWith(null))).toBe('none');
  });

  it('tints the tile green, amber, red in both light and dark', () => {
    for (const dark of [false, true]) {
      const [ok, near, over] = (['ok', 'near', 'over'] as const).map((l) => widgetPalette(dark, l));
      expect(new Set([ok.bg, near.bg, over.bg]).size).toBe(3);
      expect(new Set([ok.accent, near.accent, over.accent]).size).toBe(3);
      expect(widgetPalette(dark, 'none')).toEqual(ok);
    }
  });

  it('turns the real tree red when 90 % of the month is spent', () => {
    const s = state({ transactions: [tx('a', 9, 60), tx('m', 9, 1920, 'debit', 2)] }); // 1,980 of 2,200
    const root = tree('DailyBudget', s, SIZES.wide, true);
    const bg = (root.props as { backgroundGradient?: { from: string } }).backgroundGradient?.from;
    expect(bg).toBeDefined();
    expect(bg).not.toBe((tree('DailyBudget', state(), SIZES.wide, true).props as { backgroundGradient?: { from: string } }).backgroundGradient?.from);
  });
});

describe('every widget style', () => {
  it('is registered in app.json under the same name, with DailyBudget kept', () => {
    const plugin = (appJson.expo.plugins as unknown[]).find((p) => Array.isArray(p) && p[0] === 'react-native-android-widget') as [string, { widgets: { name: string; description?: string }[] }];
    const names = plugin[1].widgets.map((w) => w.name);
    expect(names.sort()).toEqual([...WIDGET_NAMES].sort());
    expect(names).toContain('DailyBudget');
    expect(plugin[1].widgets.every((w) => !!w.description)).toBe(true);
    expect(WIDGET_NAMES.every(isWidgetName)).toBe(true);
    expect(isWidgetName('Nope')).toBe(false);
  });

  it('deep-links "+" with the app scheme from app.json', () => {
    expect(appJson.expo.scheme).toBe(APP_SCHEME);
    expect(ADD_CASH_URI).toBe(`${APP_SCHEME}://add-cash`);
  });

  it.each(WIDGET_NAMES)('%s builds a valid native tree at every size, light and dark', (name) => {
    for (const s of [state(), state({ budgets: [] }), state({ transactions: [tx('a', 9, 160)] })]) {
      for (const size of Object.values(SIZES)) {
        for (const dark of [false, true]) {
          expect(() => tree(name, s, size, dark)).not.toThrow();
        }
      }
    }
  });

  it.each(WIDGET_NAMES)('%s never shows the monthly amount', (name) => {
    for (const size of Object.values(SIZES)) {
      const all = shown(name, state(), size);
      expect(all).not.toContain('This month');
      expect(all).not.toContain('2,200');
      expect(all).not.toMatch(/days left/);
    }
  });

  it.each(WIDGET_NAMES)('%s hides every amount when widget privacy is on', (name) => {
    const s = state({}, { hideWidgetSpending: true });
    for (const size of Object.values(SIZES)) {
      // Counts, clock times and the % of today's goal are not amounts; strip them, then no digit may remain.
      const all = shown(name, richState({}, { hideWidgetSpending: true }), size)
        .replace(/\d{1,2}:\d{2} (AM|PM)/g, '')
        .replace(/\d+%/g, '')
        .replace(/7-day/g, '')
        .replace(/\d+(d streak| days?| txns?| alerts?)/g, '');
      expect(all).not.toMatch(/\d/);
      expect(shown(name, s, size)).toContain('•••');
    }
  });

  it.each(WIDGET_NAMES)('%s has an add-cash deep link and opens the app', (name) => {
    const all = nodes(tree(name, state(), SIZES.tall));
    const props = all.map((n) => n.props as { clickAction?: string; clickActionData?: { uri?: string } });
    expect(props.some((p) => p.clickAction === 'OPEN_URI' && p.clickActionData?.uri === ADD_CASH_URI)).toBe(true);
    expect(props[0].clickAction).toBe('OPEN_APP');
  });

  it('offers a refresh button on the larger styles', () => {
    for (const name of ['DailyRing', 'WeeklyPace', 'DailyBudget'] as const) {
      const props = nodes(tree(name, state(), SIZES.tall)).map((n) => n.props as { clickAction?: string });
      expect(props.some((p) => p.clickAction === REFRESH_ACTION)).toBe(true);
    }
  });

  it('draws the rings, coins and week chart as SVG', () => {
    for (const name of ['DailyRing', 'CoinStack', 'WeeklyPace', 'Overview'] as const) {
      const svgs = nodes(tree(name, state(), SIZES.tall)).filter((n) => n.type === 'SvgWidget');
      expect(svgs.length).toBeGreaterThan(0);
      expect((svgs[0].props as { svgString?: string }).svgString).toMatch(/^<svg /);
    }
  });

  it('returns light and dark versions when the app follows the system theme', () => {
    for (const name of WIDGET_NAMES) {
      const rep = renderWidget(name, state(), { width: 320, height: 120 });
      expect(rep).toHaveProperty('light');
      expect(rep).toHaveProperty('dark');
    }
    expect(renderDailyWidget(state({}, { theme: 'dark' }), { width: 320, height: 120 })).not.toHaveProperty('light');
  });
});

describe('web gallery preview', () => {
  // Jest resolves '../Preview' to Preview.native.tsx (the Android one); load the web file itself.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { WidgetStylePreview } = require('../Preview.tsx') as typeof WebPreview;
  it.each(WIDGET_NAMES)('maps every %s primitive to RN views (light and dark, all sizes)', (name) => {
    const snap = buildWidgetSnapshot(state(), NOW);
    for (const [w, h] of Object.values(SIZES)) {
      for (const dark of [false, true]) {
        // Calling the component runs the whole walk; it must not hit an unknown node.
        const el = WidgetStylePreview({ name, snap, width: w, height: h, dark, onAction: () => {} });
        expect(el.props.style).toEqual({ width: w, height: h });
        expect(el.props.children).toBeTruthy();
      }
    }
  });
});

describe('style details', () => {
  it('ring centre shows what is left today', () => {
    const all = shown('DailyRing', state(), SIZES.square);
    expect(all).toContain('40');
    expect(all).toContain('ETB left');
  });

  it('compact shows left today', () => {
    expect(shown('CompactBudget', state(), SIZES.tiny)).toContain('ETB 40');
  });

  it('coin stack shrinks as today is spent', () => {
    const m = (s: AppState) => widgetModel(buildWidgetSnapshot(s, NOW), 170, 170);
    expect(m(state({ transactions: [] })).coins).toBe(COIN_MAX);
    expect(m(state()).coins).toBe(Math.ceil(0.4 * COIN_MAX));
    expect(m(state({ transactions: [tx('a', 9, 160)] })).coins).toBe(0);
  });

  it('weekly pace colours days lime / amber / red against the goal and shows the average', () => {
    // Goal today = (2,200 − 20 − 85) / 22 ≈ 95.2 → Dec 9: 85 is near (80 %+), Dec 8: 20 is fine, today 160 is over.
    const s = state({ transactions: [tx('a', 9, 160), tx('c', 12, 20, 'debit', 8), tx('d', 12, 85, 'debit', 9)] });
    const x = detailModel(buildWidgetSnapshot(s, NOW));
    expect(x.bars.map((b) => b.level).slice(4)).toEqual(['ok', 'near', 'over']);
    expect(x.bars[6].today).toBe(true);
    expect(x.avg).toBe('Avg 38/day'); // 265 / 7
    expect(widgetModel(buildWidgetSnapshot(s, NOW), 320, 170).weekGoal).not.toBeNull();
    const all = shown('WeeklyPace', s, SIZES.tall);
    expect(all).toContain('7-day spend');
    expect(all).toContain('Top today');
    expect(all).toContain('160 ETB');
  });
});

describe('goalStreak', () => {
  const budget = { budgets: [{ id: 'b', categoryId: null, limit: 310000 }] }; // ETB 3,100 → ~100/day

  it('counts days in a row at or under the goal, today included', () => {
    const s = state({ ...budget, transactions: [tx('a', 9, 50), tx('b', 9, 80, 'debit', 9), tx('c', 9, 90, 'debit', 8), tx('d', 9, 40, 'debit', 7)] });
    expect(goalStreak(s, NOW)).toBe(4); // Dec 7 … 10; nothing tracked before Dec 7
  });

  it('breaks on a day over its goal', () => {
    const s = state({ ...budget, transactions: [tx('a', 9, 50), tx('b', 9, 80, 'debit', 9), tx('c', 9, 400, 'debit', 8), tx('d', 9, 40, 'debit', 7)] });
    expect(goalStreak(s, NOW)).toBe(2);
  });

  it('is 0 when today is already over, without history or without any goal', () => {
    expect(goalStreak(state({ ...budget, transactions: [tx('a', 9, 500)] }), NOW)).toBe(0);
    expect(goalStreak(state({ ...budget, transactions: [] }), NOW)).toBe(0);
    expect(goalStreak(state({ budgets: [] }), NOW)).toBe(0);
  });
});

describe('rich widgets', () => {
  it('overview: left today, spent of TODAY’S goal, %, balances, streak, latest SMS', () => {
    const all = shown('Overview', richState(), SIZES.tall);
    expect(all).toContain('10 ETB');
    expect(all).toContain('Spent 90 of 100 ETB');
    expect(all).toContain('90%');
    expect(all).toContain('CBE');
    expect(all).toContain('650 ETB');
    expect(all).toContain('telebirr');
    expect(all).toContain('Streak');
    expect(all).toContain('Tomoca Coffee · -60 ETB');
    expect(all).toMatch(/Latest SMS · 9:00 AM/);
    expect(all).toContain('Cash');
    expect(all).not.toContain('Savings'); // only the top 2 balances
  });

  it('categories: today, txns, top categories and spend per source', () => {
    const all = shown('CategoryBreakdown', richState(), SIZES.tall);
    expect(all).toContain('Today’s spending');
    expect(all).toContain('90 ETB');
    expect(all).toContain('2 txns');
    expect(all).toContain('Dining & Coffee');
    expect(all).toContain('Transport');
    expect(all).toContain('CBE 60');
    expect(all).toContain('Cash 30');
    const x = detailModel(buildWidgetSnapshot(richState(), NOW));
    expect(x.segments.reduce((a, s) => a + s.weight, 0)).toBeCloseTo(1);
  });

  it('SMS feed: bank avatar, merchant, category · time, amount', () => {
    const x = detailModel(buildWidgetSnapshot(richState(), NOW));
    expect(x.feed[0]).toMatchObject({ name: 'Taxi', sub: 'Transport · 10:00 AM', amount: '-30 ETB' });
    expect(x.feed[1].avatar.initials).toBe('CB');
    expect(x.feed[0].avatar.initials).toBe('ብ'); // cash
    const all = shown('SmsFeed', richState(), SIZES.tall);
    expect(all).toContain('Recent bank SMS');
    expect(all).toContain('Live');
    expect(all).toContain('Tomoca Coffee');
  });

  it('masks balances too when widget privacy is on', () => {
    const x = detailModel(buildWidgetSnapshot(richState({}, { hideWidgetSpending: true }), NOW));
    expect(x.accounts.map((a) => a.amount)).toEqual(['•••', '•••']);
    expect(x.latest?.amount).toBe('•••');
  });

  it('clockTime formats 12-hour times', () => {
    expect(clockTime(new Date(2026, 0, 1, 0, 5).getTime())).toBe('12:05 AM');
    expect(clockTime(new Date(2026, 0, 1, 14, 14).getTime())).toBe('2:14 PM');
  });
});

describe('Daily budget widget', () => {
  it('shows what is left, the goal and what was spent at the narrow size', () => {
    const all = shown('DailyBudget', state(), SIZES.narrow);
    expect(all).toContain('Left today');
    expect(all).toContain('ETB 40');
    expect(all).toContain('Goal 100');
    expect(all).toContain('Spent 60');
  });

  it.each([['wide'], ['tall']] as const)('shows left, goal and spent at the %s size', (size) => {
    const all = shown('DailyBudget', state(), SIZES[size], true);
    expect(all).toContain('Left today');
    expect(all).toContain('ETB 40');
    expect(all).toContain('Goal ETB 100');
    expect(all).toContain('Spent ETB 60');
    expect(all).toContain('Auto goal');
    expect(all).toContain('On track');
  });

  it('switches to "Over today" when the goal is exceeded', () => {
    const s = state({ transactions: [tx('a', 9, 160)] });
    for (const size of Object.values(SIZES)) {
      const all = shown('DailyBudget', s, size);
      expect(all).toContain('Over today');
      expect(all).toContain('ETB 60');
    }
    expect(widgetModel(buildWidgetSnapshot(s, NOW), 180, 110).tone).toBe('over');
  });

  it('lists recent transactions only at the tall size', () => {
    expect(shown('DailyBudget', state(), SIZES.tall)).toContain('Shop a');
    expect(shown('DailyBudget', state(), SIZES.wide)).not.toContain('Shop a');
  });

  it('labels a goal the user set for today', () => {
    const s = state({}, { dailyGoal: { day: dayKey(NOW), amount: 50000 } });
    const all = shown('DailyBudget', s, SIZES.wide);
    expect(all).toContain('Your goal');
    expect(all).toContain('Goal ETB 500');
    expect(all).toContain('ETB 440');
  });

  it('shows spending and asks for a daily goal when there is no budget', () => {
    const s = state({ budgets: [] });
    const narrow = shown('DailyBudget', s, SIZES.narrow);
    expect(narrow).toContain('Spent today');
    expect(narrow).toContain('ETB 60');
    expect(narrow).toContain('Set a daily goal');
  });

  it('speaks Amharic when the app does', () => {
    expect(shown('DailyBudget', state({}, { language: 'am' }), SIZES.wide)).toContain('ዛሬ ቀሪ');
  });
});
