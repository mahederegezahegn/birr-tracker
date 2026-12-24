/**
 * Words and numbers for the richer widgets (Overview, Categories, Weekly pace, SMS feed), on top of
 * widgetModel(). Pure, shared with the gallery, unit-tested. Still no monthly amounts: "Spent X of Y"
 * is against TODAY'S goal. With widget privacy on every amount (balances too) becomes "•••".
 */
import { formatCompact, formatEtb } from '@/data/money';
import type { BankKey, Santim } from '@/data/types';
import { BANK_LIST, OTHER_BANK } from '@/parsing/banks';

import { MASK } from './model';
import type { WidgetSnapshot, WidgetTx } from './snapshot';

const TEXT = {
  en: {
    etb: 'ETB',
    left: 'left',
    leftToday: 'Left today',
    dailyLeft: 'Daily left',
    spentOf: (a: string, b: string) => `Spent ${a} of ${b}`,
    streak: 'Streak',
    days: (n: number) => (n === 1 ? '1 day' : `${n} days`),
    streakChip: (n: number) => `🔥 ${n}d streak`,
    latestSms: 'Latest SMS',
    noSms: 'No bank SMS yet',
    cash: 'Cash',
    todaysSpending: 'Today’s spending',
    txns: (n: number) => (n === 1 ? '1 txn' : `${n} txns`),
    noSpending: 'Nothing spent yet today',
    week: '7-day spend',
    avg: (v: string) => `Avg ${v}/day`,
    topToday: 'Top today',
    smsToday: 'SMS today',
    alerts: (n: number) => (n === 1 ? '1 alert' : `${n} alerts`),
    recentSms: 'Recent bank SMS',
    live: 'Live',
    nothing: 'No transactions yet',
    noAccounts: 'No accounts yet',
  },
  am: {
    etb: 'ብር',
    left: 'ቀሪ',
    leftToday: 'ዛሬ ቀሪ',
    dailyLeft: 'የቀን ቀሪ',
    spentOf: (a: string, b: string) => `ከ${b} ${a} ወጪ`,
    streak: 'ተከታታይ',
    days: (n: number) => `${n} ቀን`,
    streakChip: (n: number) => `🔥 ${n} ቀን`,
    latestSms: 'የቅርብ መልዕክት',
    noSms: 'እስካሁን የባንክ መልዕክት የለም',
    cash: 'ጥሬ',
    todaysSpending: 'የዛሬ ወጪ',
    txns: (n: number) => `${n} ግብይት`,
    noSpending: 'ዛሬ እስካሁን ወጪ የለም',
    week: 'የ7 ቀን ወጪ',
    avg: (v: string) => `አማካይ ${v}/ቀን`,
    topToday: 'የዛሬ ትልቁ',
    smsToday: 'የዛሬ መልዕክት',
    alerts: (n: number) => `${n} ማሳወቂያ`,
    recentSms: 'የቅርብ የባንክ መልዕክቶች',
    live: 'ቀጥታ',
    nothing: 'እስካሁን ግብይት የለም',
    noAccounts: 'እስካሁን ሂሳብ የለም',
  },
} as const;

/** Avatar colours and initials per bank (cash = null). */
// From the bank registry (src/parsing/banks.ts).
const BANKS = {
  ...Object.fromEntries(BANK_LIST.map(([k, b]) => [k, { initials: b.initials, color: b.color }])),
  other: { initials: OTHER_BANK.initials, color: OTHER_BANK.color },
} as Record<BankKey, { initials: string; color: `#${string}` }>;
const CASH_AVATAR = { initials: 'ብ', color: '#14532D' as `#${string}` };

export function bankAvatar(bank: BankKey | null) {
  return bank ? BANKS[bank] : CASH_AVATAR;
}

/** "2:14 PM" (no Intl: the headless widget runtime may lack locale data). */
export function clockTime(t: number) {
  const d = new Date(t);
  const h = d.getHours();
  return `${h % 12 === 0 ? 12 : h % 12}:${String(d.getMinutes()).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
}

/** Week bar level: over the goal, near it (80 %+), or fine. */
export type BarLevel = 'ok' | 'near' | 'over';

export type DetailModel = {
  /** "1,450 ETB" left today (or spent today without a goal). */
  left: string;
  leftLabel: string;
  dailyLeftLabel: string;
  /** "Spent 1,050 of 2,500 ETB" (null without a goal or when hidden). */
  spentOf: string | null;
  /** "58%" of today's goal spent (null without a goal). */
  percent: string | null;
  /** 0..1 of today's goal spent. */
  percentRatio: number;
  accounts: { label: string; amount: string; color: string }[];
  streakLabel: string;
  streak: string;
  streakChip: string;
  latest: { name: string; amount: string; line: string; avatar: { initials: string; color: string } } | null;
  noSms: string;
  cash: string;
  todaysSpending: string;
  spentToday: string;
  /** "1,450 left" (null without a goal). */
  leftShort: string | null;
  txns: string;
  noSpending: string;
  /** Top 4 categories today. */
  categories: { name: string; color: string; amount: string }[];
  /** Coloured segments for the breakdown bar (top 4 + the rest), weights sum to 1. */
  segments: { color: string; weight: number }[];
  /** "CBE 530 · telebirr 400 · Cash 120" pieces (top 3). */
  sources: { label: string; amount: string }[];
  weekTitle: string;
  avg: string;
  bars: { label: string; ratio: number; level: BarLevel; today: boolean }[];
  topTodayLabel: string;
  topToday: string;
  smsTodayLabel: string;
  smsToday: string;
  recentSms: string;
  live: string;
  feed: { name: string; sub: string; amount: string; credit: boolean; avatar: { initials: string; color: string } }[];
  nothing: string;
  noAccounts: string;
  etb: string;
};

const DAY_LETTERS = { en: ['S', 'M', 'T', 'W', 'T', 'F', 'S'], am: ['እ', 'ሰ', 'ማ', 'ረ', 'ሐ', 'ዓ', 'ቅ'] } as const;
const roundBirr = (v: Santim) => Math.round(v / 100) * 100;
/** "1,450" — whole birr with separators. */
const plain = (v: Santim) => formatEtb(roundBirr(v)).replace(/^ETB\s*/, '');

export function detailModel(snap: WidgetSnapshot): DetailModel {
  const t = TEXT[snap.language];
  const hidden = snap.hidden;
  const num = (v: Santim) => (hidden ? MASK : plain(v));
  const etb = (v: Santim) => (hidden ? MASK : `${plain(v)} ${t.etb}`);
  const signed = (tx: WidgetTx) => (hidden ? MASK : `${tx.credit ? '+' : '-'}${plain(tx.amount)} ${t.etb}`);
  const d = snap.daily;
  const goal = d?.allowance ?? 0;
  const spentRatio = d ? Math.max(0, Math.min(1, d.ratio)) : 0;

  const totalCat = snap.categories.reduce((a, c) => a + c.amount, 0);
  const top4 = snap.categories.slice(0, 4);
  const rest = snap.categories.slice(4).reduce((a, c) => a + c.amount, 0);
  const segments = totalCat > 0 ? [...top4.map((c) => ({ color: c.color, weight: c.amount / totalCat })), ...(rest > 0 ? [{ color: '#9CA3AF', weight: rest / totalCat }] : [])] : [];

  const weekTotal = snap.week.reduce((a, w) => a + w.spent, 0);
  const top = Math.max(1, goal * 1.25, ...snap.week.map((w) => w.spent));

  return {
    left: d ? etb(Math.abs(d.remaining)) : etb(snap.spentToday),
    leftLabel: t.leftToday,
    dailyLeftLabel: t.dailyLeft,
    spentOf: d && !hidden ? t.spentOf(plain(d.spentToday), `${plain(goal)} ${t.etb}`) : null,
    percent: d ? `${Math.round((d.allowance > 0 ? d.spentToday / d.allowance : d.spentToday > 0 ? 1 : 0) * 100)}%` : null,
    percentRatio: spentRatio,
    accounts: snap.accounts.map((a) => ({ label: a.label, amount: etb(a.balance), color: bankAvatar(a.bank).color })),
    streakLabel: t.streak,
    streak: t.days(snap.streak),
    streakChip: t.streakChip(snap.streak),
    latest: snap.latestSms
      ? { name: snap.latestSms.name, amount: signed(snap.latestSms), line: `${t.latestSms} · ${clockTime(snap.latestSms.at)}`, avatar: bankAvatar(snap.latestSms.bank) }
      : null,
    noSms: t.noSms,
    cash: t.cash,
    todaysSpending: t.todaysSpending,
    spentToday: etb(snap.spentToday),
    leftShort: d ? `${num(Math.max(0, d.remaining))} ${t.left}` : null,
    txns: t.txns(snap.txCountToday),
    noSpending: t.noSpending,
    categories: top4.map((c) => ({ name: c.name, color: c.color, amount: num(c.amount) })),
    segments,
    sources: snap.sources.slice(0, 3).map((s) => ({ label: s.label, amount: num(s.amount) })),
    weekTitle: t.week,
    avg: t.avg(hidden ? MASK : formatCompact(Math.round(weekTotal / 7))),
    bars: snap.week.map((w, i) => ({
      label: DAY_LETTERS[snap.language][w.day] ?? '',
      ratio: Math.max(0, Math.min(1, w.spent / top)),
      level: goal > 0 && w.spent > goal ? 'over' : goal > 0 && w.spent >= goal * 0.8 ? 'near' : 'ok',
      today: i === snap.week.length - 1,
    })),
    topTodayLabel: t.topToday,
    topToday: etb(snap.topToday),
    smsTodayLabel: t.smsToday,
    smsToday: t.alerts(snap.smsToday),
    recentSms: t.recentSms,
    live: t.live,
    feed: snap.recent.map((r) => ({
      name: r.name,
      sub: [r.category, clockTime(r.at)].filter(Boolean).join(' · '),
      amount: signed(r),
      credit: r.credit,
      avatar: bankAvatar(r.bank),
    })),
    nothing: t.nothing,
    noAccounts: t.noAccounts,
    etb: t.etb,
  };
}
