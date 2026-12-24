/**
 * Small cards for planning features (bills, savings, payday). Reused by the Reports screen and
 * placed on Home by the coordinator. Each card reads the store itself and links to its screen.
 */
import { router, type Href } from 'expo-router';
import { useEffect, useMemo, type ReactNode } from 'react';
import { Platform, Pressable, View } from 'react-native';
import Animated, { Easing, useAnimatedProps, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';

import { daysUntilPayday, paydayDay, payPeriod } from '@/data/income';
import { formatEtb } from '@/data/money';
import { billsSummary, recurringPayments, type RecurringPayment } from '@/data/recurring';
import { startOfDay } from '@/data/selectors';
import { useAppState } from '@/data/store';
import type { AppState, Language, SavingsGoal } from '@/data/types';
import { useToday } from '@/data/useToday';
import { useT } from '@/i18n';
import { radius, space, useColors } from '@/theme';

import { AppText, Card, Icon, type IconName } from './primitives';

export const go = (path: string) => router.push(path as Href);

/** "Dec 26" in the app language. */
export const shortDate = (t: number, language: Language) => new Date(t).toLocaleDateString(language === 'am' ? 'am-ET' : 'en-US', { month: 'short', day: 'numeric' });

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

/** Ring progress (0-1) with optional content in the middle. Animates on the phone; static on web. */
export function ProgressRing({ ratio, size = 64, thickness = 7, color, track, children }: { ratio: number; size?: number; thickness?: number; color?: string; track?: string; children?: ReactNode }) {
  const c = useColors();
  const reduced = useReducedMotion();
  const animate = Platform.OS !== 'web' && !reduced;
  const pct = Math.max(0, Math.min(1, ratio));
  const r = (size - thickness) / 2;
  const circ = 2 * Math.PI * r;
  const p = useSharedValue(animate ? 0 : pct);
  useEffect(() => {
    p.value = animate ? withTiming(pct, { duration: 900, easing: Easing.out(Easing.cubic) }) : pct;
  }, [pct, animate, p]);
  const animatedProps = useAnimatedProps(() => ({ strokeDashoffset: circ * (1 - p.value) }));
  return (
    <View style={{ width: size, height: size }} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: Math.round(pct * 100) }}>
      <Svg width={size} height={size} style={{ transform: [{ rotate: '-90deg' }] }}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={track ?? c.surfaceContainerHigh} strokeWidth={thickness} fill="none" />
        {animate ? (
          <AnimatedCircle cx={size / 2} cy={size / 2} r={r} stroke={color ?? c.primary} strokeWidth={thickness} fill="none" strokeLinecap="round" strokeDasharray={`${circ} ${circ}`} animatedProps={animatedProps} />
        ) : (
          pct > 0 && <Circle cx={size / 2} cy={size / 2} r={r} stroke={color ?? c.primary} strokeWidth={thickness} fill="none" strokeLinecap="round" strokeDasharray={`${circ} ${circ}`} strokeDashoffset={circ * (1 - pct)} />
        )}
      </Svg>
      <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' }}>{children}</View>
    </View>
  );
}

export function billTone(status: RecurringPayment['status']) {
  return status === 'paid' ? 'success' : status === 'overdue' ? 'error' : status === 'dueSoon' ? 'warning' : 'neutral';
}

export const billStatusKey = { paid: 'billPaid', upcoming: 'billUpcoming', dueSoon: 'billDueSoon', overdue: 'billOverdue' } as const;

function CardHeader({ icon, title, trailing }: { icon: IconName; title: string; trailing?: string }) {
  const c = useColors();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
      <View style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: c.secondaryContainer, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name={icon} size={18} color={c.onSecondaryContainer} />
      </View>
      <AppText variant="subtitle" style={{ flex: 1 }}>
        {title}
      </AppText>
      {trailing ? (
        <AppText variant="label" style={{ fontVariant: ['tabular-nums'] }}>
          {trailing}
        </AppText>
      ) : null}
      <Icon name="chevron-right" size={20} color={c.textMuted} />
    </View>
  );
}

function upcomingData(s: AppState, now = Date.now()) {
  const bills = recurringPayments(s, now);
  return { next: bills.filter((b) => !b.paidThisPeriod).slice(0, 3), summary: billsSummary(bills, now), count: bills.length };
}

/** Next unpaid bills (up to 3) and what is still due this month. Tap → Bills. */
export function UpcomingBillsCard() {
  const c = useColors();
  const s = useAppState();
  const { t, language } = useT();
  const today = useToday();
  // eslint-disable-next-line react-hooks/exhaustive-deps -- today: recompute after midnight
  const data = useMemo(() => upcomingData(s), [s, today]);
  if (data.count === 0) return null;
  return (
    <Card onPress={() => go('/bills')} style={{ gap: space.md }}>
      <CardHeader icon="calendar-clock" title={t('upcomingBills')} trailing={formatEtb(data.summary.dueThisMonth)} />
      {data.next.length === 0 ? (
        <AppText variant="caption" muted>
          {t('upcomingNone')}
        </AppText>
      ) : (
        data.next.map((b) => (
          <View key={b.key} style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
            <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: b.status === 'overdue' ? c.error : b.status === 'dueSoon' ? c.warning : c.outline }} />
            <AppText variant="label" style={{ flex: 1 }} numberOfLines={1}>
              {b.name}
            </AppText>
            <AppText variant="caption" muted>
              {b.status === 'overdue' ? t('billOverdue') : shortDate(b.nextDue, language)}
            </AppText>
            <AppText variant="label" style={{ fontVariant: ['tabular-nums'], minWidth: 72, textAlign: 'right' }}>
              {formatEtb(b.amount)}
            </AppText>
          </View>
        ))
      )}
    </Card>
  );
}

/** Goal most worth showing: the unfinished one closest to its target, else the newest. */
export function featuredGoal(goals: SavingsGoal[]): SavingsGoal | null {
  const open = goals.filter((g) => g.saved < g.target).sort((a, b) => b.saved / b.target - a.saved / a.target);
  return open[0] ?? goals[goals.length - 1] ?? null;
}

/** Featured savings goal with a progress ring, or a prompt to start one. Tap → Savings. */
export function SavingsCard() {
  const c = useColors();
  const s = useAppState();
  const { t } = useT();
  const goal = featuredGoal(s.savingsGoals);
  if (!goal) {
    return (
      <Card onPress={() => go('/savings')} tone="container">
        <CardHeader icon="piggy-bank-outline" title={t('savingsCardEmpty')} />
      </Card>
    );
  }
  const ratio = goal.target > 0 ? goal.saved / goal.target : 0;
  return (
    <Card onPress={() => go('/savings')} style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
      <ProgressRing ratio={ratio} size={56} thickness={6} color={ratio >= 1 ? c.success : c.primary}>
        <AppText style={{ fontSize: 20 }}>{goal.icon || '🎯'}</AppText>
      </ProgressRing>
      <View style={{ flex: 1, gap: 2 }}>
        <AppText variant="caption" muted>
          {t('savingsTitle')}
          {s.savingsGoals.length > 1 ? ` · ${t('entrySavingsSub', { n: s.savingsGoals.length })}` : ''}
        </AppText>
        <AppText variant="subtitle" numberOfLines={1}>
          {goal.name}
        </AppText>
        <AppText variant="caption" muted style={{ fontVariant: ['tabular-nums'] }}>
          {t('savingsOf', { saved: formatEtb(goal.saved), target: formatEtb(goal.target) })} · {Math.min(100, Math.round(ratio * 100))}%
        </AppText>
      </View>
      <Icon name="chevron-right" size={20} color={c.textMuted} />
    </Card>
  );
}

function paydayInfo(s: AppState, now = Date.now()) {
  const day = paydayDay(s, now);
  if (day == null) return null;
  return { isToday: payPeriod(day, now).start === startOfDay(now), days: daysUntilPayday(s, now) ?? 0 };
}

/** "Payday in 5 days" pill; renders nothing when the payday is unknown. Tap → Payday & planning. */
export function PaydayChip() {
  const c = useColors();
  const s = useAppState();
  const { t } = useT();
  const today = useToday();
  // eslint-disable-next-line react-hooks/exhaustive-deps -- today: recompute after midnight
  const info = useMemo(() => paydayInfo(s), [s, today]);
  if (!info) return null;
  const label = info.isToday ? t('paydayToday') : info.days === 1 ? t('paydayTomorrow') : t('paydayInDays', { n: info.days });
  return (
    <Pressable
      onPress={() => go('/planning')}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [
        { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', backgroundColor: c.accentPop, borderRadius: radius.pill, paddingHorizontal: 12, paddingVertical: 6 },
        pressed && { opacity: 0.8 },
      ]}>
      <Icon name="cash-clock" size={16} color={c.onAccentPop} />
      <AppText variant="caption" color={c.onAccentPop} style={{ fontWeight: '700' }}>
        {label}
      </AppText>
    </Pressable>
  );
}
