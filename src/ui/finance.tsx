import { useEffect, useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Pressable, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { formatEtb } from '@/data/money';
import type { DailyBudget } from '@/data/selectors';
import type { Account, Category, Santim, Transaction } from '@/data/types';
import { useT } from '@/i18n';
import { radius, space, useColors } from '@/theme';

import { BANK_COLORS } from './expense';
import { AppText, Button, Icon, Pill, PressScale, ProgressBar, type IconName } from './primitives';

/** Animates a number from its previous value to `value` (skipped when the OS asks for reduced motion). */
export function useCountUp(value: number, duration = 700) {
  const [shown, setShown] = useState(value);
  const from = useRef(value);
  useEffect(() => {
    let frame = 0;
    let cancelled = false;
    const start = from.current;
    AccessibilityInfo.isReduceMotionEnabled()
      .catch(() => false)
      .then((reduce) => {
        if (cancelled) return;
        if (reduce || start === value) {
          from.current = value;
          setShown(value);
          return;
        }
        const t0 = Date.now();
        const tick = () => {
          const p = Math.min(1, (Date.now() - t0) / duration);
          const eased = 1 - Math.pow(1 - p, 3);
          setShown(Math.round(start + (value - start) * eased));
          if (p < 1) frame = requestAnimationFrame(tick);
          else from.current = value;
        };
        frame = requestAnimationFrame(tick);
      });
    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
      from.current = value;
    };
  }, [value, duration]);
  return shown;
}

/** Rounds santim to whole birr (down by default; `up` for over-spend amounts). */
export const toWholeBirr = (amount: Santim, up = false): Santim => (up ? Math.ceil(Math.abs(amount) / 100) : Math.floor(Math.abs(amount) / 100)) * 100;

/** "ETB 1,085" — goals and allowances are shown in whole birr. */
export const formatBirr = (amount: Santim, opts: { up?: boolean; sign?: '-' | '+' | null } = {}) => formatEtb(toWholeBirr(amount, opts.up), { sign: opts.sign });

function AnimatedAmount({ value, sign, color, size }: { value: Santim; sign?: '-' | null; color: string; size: number }) {
  const shown = useCountUp(value);
  // Whole birr while counting too, so no santim flicker mid-animation.
  const text = formatEtb(Math.round(shown / 100) * 100, { sign });
  return (
    <AppText
      variant="display"
      color={color}
      numberOfLines={1}
      adjustsFontSizeToFit
      accessibilityLabel={formatEtb(value, { sign })}
      style={{ fontSize: size, lineHeight: size * 1.15, fontVariant: ['tabular-nums'] }}>
      {text}
    </AppText>
  );
}

/** Secondary button for the dark hero card (an outline in the hero text colour). */
function HeroButton({ label, icon, onPress }: { label: string; icon: IconName; onPress?: () => void }) {
  const c = useColors();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [
        {
          minHeight: 48,
          borderRadius: radius.pill,
          borderWidth: 1,
          borderColor: 'rgba(255,255,255,0.45)',
          paddingHorizontal: space.lg,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 8,
        },
        pressed && { backgroundColor: 'rgba(255,255,255,0.12)' },
      ]}>
      <Icon name={icon} size={18} color={c.heroText} />
      <AppText variant="label" color={c.heroText} numberOfLines={1} style={{ flexShrink: 1 }}>
        {label}
      </AppText>
    </Pressable>
  );
}

/**
 * Colours for today's progress on the dark hero card. The bar track is a dark wash (not a light
 * one) so the coral "over" fill keeps ≥ 3:1 contrast against it on every accent's hero colour.
 */
export const HERO_OVER = '#FF8A80';
export const HERO_NEAR = '#FBBF24';
export const HERO_TRACK = 'rgba(0,0,0,0.28)';
const heroFill = (level: DailyBudget['level'], ok: string) => (level === 'over' ? HERO_OVER : level === 'near' ? HERO_NEAR : ok);

/** Small ring showing the share of today's goal that is still left. */
export function GoalRing({ left, color, size = 60, label }: { left: number; color: string; size?: number; label: string }) {
  const c = useColors();
  const stroke = 6;
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const pct = Math.max(0, Math.min(1, left));
  return (
    <View style={{ width: size, height: size }} accessible accessibilityRole="image" accessibilityLabel={label}>
      <Svg width={size} height={size} style={{ transform: [{ rotate: '-90deg' }] }}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={HERO_TRACK} strokeWidth={stroke} fill="none" />
        {pct > 0 && (
          <Circle cx={size / 2} cy={size / 2} r={r} stroke={color} strokeWidth={stroke} fill="none" strokeLinecap="round" strokeDasharray={`${circ * pct} ${circ}`} />
        )}
      </Svg>
      <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' }}>
        <AppText variant="label" color={c.heroText} style={{ fontSize: 14, fontWeight: '800', fontVariant: ['tabular-nums'] }}>
          {Math.round(pct * 100)}%
        </AppText>
      </View>
    </View>
  );
}

/**
 * Hero card (Stitch "Daily goal"): what can still be spent today against today's goal (automatic
 * from the monthly budget, or one the user set for today), a ring with the % left, today's spend
 * and the month's progress. Without any goal it shows today's spending with calls to set one.
 * Goals and amounts left are shown in whole birr.
 */
export function DailyBudgetCard({
  daily,
  spentToday,
  onSetBudget,
  onAdjustGoal,
  compact,
  smsToday,
}: {
  daily: DailyBudget | null;
  spentToday: Santim;
  onSetBudget: () => void;
  /** Opens the "today's goal" sheet. */
  onAdjustGoal?: () => void;
  compact?: boolean;
  /** SMS transactions imported today (shown bottom-right). */
  smsToday?: number;
}) {
  const c = useColors();
  const { t } = useT();
  const fg = c.heroText;
  const big = compact ? 34 : 40;
  const pad = compact ? space.md : space.lg;

  if (!daily) {
    return (
      <View style={{ backgroundColor: c.heroBg, borderRadius: radius.xl, padding: pad, gap: space.sm }}>
        <AppText variant="caption" color={fg} style={{ opacity: 0.8 }}>
          {t('spentToday')}
        </AppText>
        <AnimatedAmount value={spentToday} color={fg} size={big} />
        <AppText variant="caption" color={fg} style={{ opacity: 0.85 }}>
          {t('noGoalHint')}
        </AppText>
        <View style={{ gap: space.sm, marginTop: space.xs }}>
          {onAdjustGoal && <Button label={t('setTodaysGoal')} icon="flag-outline" kind="tonal" onPress={onAdjustGoal} />}
          <HeroButton label={t('setMonthlyBudget')} icon="wallet-plus-outline" onPress={onSetBudget} />
        </View>
      </View>
    );
  }

  const over = daily.remaining < 0;
  const goal = formatBirr(daily.allowance);
  const fill = heroFill(daily.level, c.accentPop);
  const leftShare = daily.allowance > 0 ? Math.max(0, daily.remaining) / daily.allowance : 0;
  const hasMonth = daily.monthLimit > 0;
  // In payday mode the budget covers the pay period, so show what was spent since the last payday.
  const periodSpent = daily.period === 'payday' ? daily.periodSpent : daily.monthSpent;
  const monthRatio = hasMonth ? periodSpent / daily.monthLimit : 0;
  const goalKind = t(daily.custom ? 'yourGoal' : 'autoGoal');
  const amount = over ? toWholeBirr(daily.remaining, true) : toWholeBirr(daily.remaining);
  const overText = t('ui3OverBy', { amount: formatBirr(daily.remaining, { up: true }) });

  return (
    <View style={{ backgroundColor: c.heroBg, borderRadius: radius.xl, padding: pad, gap: space.sm, overflow: 'hidden' }}>
      {/* soft glow, like the Stitch hero */}
      <View pointerEvents="none" style={{ position: 'absolute', right: -50, top: -60, width: 180, height: 180, borderRadius: 90, backgroundColor: c.accentPop, opacity: 0.1 }} />

      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: space.md }}>
        <View
          style={{ flex: 1, minWidth: 0, gap: space.xs }}
          accessible
          accessibilityLabel={`${over ? overText : `${t('safeToSpendToday')}: ${formatBirr(daily.remaining)}`}. ${t('todaysGoal')}: ${goal}, ${goalKind}. ${t('ui3SpentTodayN', { amount: formatEtb(daily.spentToday) })}`}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: 'rgba(255,255,255,0.12)', borderRadius: radius.pill, paddingHorizontal: 8, paddingVertical: 3 }}>
              <Icon name="flag-checkered" size={12} color={c.accentPop} />
              <AppText variant="caption" color={fg} style={{ fontSize: 11, fontWeight: '700' }} numberOfLines={1}>
                {t('ui3DailyGoal')} · {goalKind}
              </AppText>
            </View>
            {over && (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: '#C62828', borderRadius: radius.pill, paddingHorizontal: 8, paddingVertical: 3 }}>
                <Icon name="alert-circle" size={12} color="#FFFFFF" />
                <AppText variant="caption" color="#FFFFFF" style={{ fontSize: 11, fontWeight: '800' }} numberOfLines={1}>
                  {overText}
                </AppText>
              </View>
            )}
          </View>
          <AnimatedAmount value={amount} sign={over ? '-' : null} color={fg} size={big} />
          <AppText variant="caption" color={fg} style={{ opacity: 0.85, fontVariant: ['tabular-nums'] }} numberOfLines={1} adjustsFontSizeToFit>
            {t(over ? 'ui3OverToday' : 'ui3LeftToSpend', { goal })}
          </AppText>
        </View>
        <View style={{ alignItems: 'center', gap: 6 }}>
          <GoalRing left={leftShare} color={fill} size={compact ? 54 : 60} label={t('ui3PctLeft', { n: Math.round(leftShare * 100) })} />
          {onAdjustGoal && (
            <Pressable
              onPress={onAdjustGoal}
              accessibilityRole="button"
              accessibilityLabel={t('adjustGoal')}
              hitSlop={6}
              style={({ pressed }) => [
                { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 32, paddingHorizontal: 10, borderRadius: radius.pill, backgroundColor: 'rgba(255,255,255,0.14)' },
                pressed && { backgroundColor: 'rgba(255,255,255,0.26)' },
              ]}>
              <Icon name="pencil-outline" size={14} color={fg} />
            </Pressable>
          )}
        </View>
      </View>

      <ProgressBar ratio={daily.ratio} color={fill} track={HERO_TRACK} height={10} />
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: space.sm }}>
        <AppText variant="caption" color={fg} style={{ opacity: 0.9, fontVariant: ['tabular-nums'], flexShrink: 1 }} numberOfLines={1}>
          {t('ui3SpentTodayN', { amount: formatEtb(daily.spentToday) })}
        </AppText>
        {smsToday != null && smsToday > 0 && (
          <AppText variant="caption" color={c.accentPop} style={{ fontWeight: '700' }} numberOfLines={1}>
            {t('ui3SmsTodayN', { n: smsToday })}
          </AppText>
        )}
      </View>

      {hasMonth && (
        <View style={{ gap: 6, marginTop: space.xs, paddingTop: space.sm, borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.12)' }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: space.sm }}>
            <AppText variant="caption" color={fg} style={{ opacity: 0.8, flexShrink: 1 }} numberOfLines={1}>
              {t('monthProgress')} · {t('daysLeftN', { n: daily.daysLeft })}
            </AppText>
            <AppText variant="caption" color={fg} style={{ fontVariant: ['tabular-nums'], fontWeight: '700', textAlign: 'right' }} numberOfLines={1} adjustsFontSizeToFit>
              {formatBirr(periodSpent)} / {formatBirr(daily.monthLimit)}
            </AppText>
          </View>
          <ProgressBar ratio={monthRatio} color={monthRatio >= 1 ? HERO_OVER : 'rgba(255,255,255,0.75)'} track={HERO_TRACK} height={5} />
        </View>
      )}
    </View>
  );
}

/** Compact one-line daily summary (Budgets tab): goal, left today, and an edit button. */
export function DailySummaryRow({ daily, onAdjustGoal, onSetBudget }: { daily: DailyBudget | null; onAdjustGoal: () => void; onSetBudget: () => void }) {
  const c = useColors();
  const { t } = useT();
  if (!daily) {
    return (
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, backgroundColor: c.surfaceBright, borderRadius: radius.lg, borderWidth: 1, borderColor: c.outlineVariant, padding: space.md }}>
        <Icon name="flag-outline" size={20} color={c.textMuted} />
        <AppText variant="caption" muted style={{ flex: 1 }} numberOfLines={2}>
          {t('noGoalHint')}
        </AppText>
        <Button label={t('setTodaysGoal')} compact kind="tonal" onPress={onAdjustGoal} />
      </View>
    );
  }
  const over = daily.remaining < 0;
  const color = over ? c.error : daily.level === 'near' ? c.warning : c.primary;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, backgroundColor: c.surfaceBright, borderRadius: radius.lg, borderWidth: 1, borderColor: over ? c.error : c.outlineVariant, padding: space.md }}>
      <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: color + '1F', alignItems: 'center', justifyContent: 'center' }}>
        <Icon name="flag-checkered" size={20} color={color} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }} accessible accessibilityLabel={`${t('todaysGoal')}: ${formatBirr(daily.allowance)}. ${over ? t('ui3OverBy', { amount: formatBirr(daily.remaining, { up: true }) }) : `${t('ui3LeftToday')}: ${formatBirr(daily.remaining)}`}`}>
        <AppText variant="caption" muted numberOfLines={1}>
          {t('todaysGoal')} · {t(daily.custom ? 'yourGoal' : 'autoGoal')}
        </AppText>
        <AppText variant="subtitle" style={{ fontVariant: ['tabular-nums'] }} numberOfLines={1} adjustsFontSizeToFit>
          {formatBirr(daily.allowance)}
        </AppText>
      </View>
      <View style={{ alignItems: 'flex-end' }}>
        <AppText variant="caption" muted numberOfLines={1}>
          {t(over ? 'ui3OverTodayShort' : 'ui3LeftToday')}
        </AppText>
        <AppText variant="label" color={over ? c.error : c.text} style={{ fontVariant: ['tabular-nums'], fontWeight: '800' }} numberOfLines={1}>
          {over ? formatBirr(daily.remaining, { up: true, sign: '-' }) : formatBirr(daily.remaining)}
        </AppText>
      </View>
      <Pressable
        onPress={onAdjustGoal}
        onLongPress={onSetBudget}
        accessibilityRole="button"
        accessibilityLabel={t('adjustGoal')}
        hitSlop={4}
        style={({ pressed }) => ({ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: pressed ? c.surfaceContainerHigh : c.surfaceContainer })}>
        <Icon name="pencil-outline" size={20} color={c.text} />
      </Pressable>
    </View>
  );
}

export function CategoryIcon({ category, size = 40 }: { category?: Category | null; size?: number }) {
  const c = useColors();
  const color = category?.color ?? c.textMuted;
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: color + '22',
        alignItems: 'center',
        justifyContent: 'center',
      }}>
      <Icon name={category?.icon ?? 'help-circle-outline'} size={size * 0.5} color={color} />
    </View>
  );
}

const time = (t: number) => new Date(t).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });

export function TransactionRow({
  tx,
  category,
  account,
  onPress,
  onLongPress,
  showCategory = true,
  selected,
  leading,
  hint,
}: {
  tx: Transaction;
  category?: Category;
  account?: Account;
  onPress?: () => void;
  /** Optional: long-press handler (quick actions). */
  onLongPress?: () => void;
  showCategory?: boolean;
  /** Select mode: `true`/`false` shows a checkbox instead of the icon; undefined = normal row. */
  selected?: boolean;
  /** Replaces the category icon (e.g. a bank avatar). */
  leading?: ReactNode;
  /** Extra muted text appended to the meta line (e.g. "Swipe"). */
  hint?: string;
}) {
  const c = useColors();
  const { t, categoryName } = useT();
  const isCredit = tx.direction === 'credit';
  const source = account?.label ?? t('cash');
  const meta = tx.isInternalTransfer
    ? `${t('internalTransfer')} · ${t('excludedFromSpending')}`
    : [source, showCategory ? categoryName(category) : null, time(tx.occurredAt), hint].filter(Boolean).join(' · ');
  const label = `${tx.counterparty}, ${isCredit ? '+' : '-'}${formatEtb(tx.amount)}`;
  // PressScale puts its style on an outer wrapper, so the row layout lives on an inner View there.
  const layoutStyle = { flexDirection: 'row' as const, alignItems: 'center' as const, gap: space.md, padding: space.md };
  const boxStyle = {
    backgroundColor: selected ? c.secondaryContainer : tx.isInternalTransfer ? c.surfaceContainer : c.surfaceBright,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: selected ? c.primary : c.outlineVariant,
  };
  const rowStyle = { ...layoutStyle, ...boxStyle };
  const body = (
    <>
      {selected !== undefined ? (
        <View
          style={{
            width: 40,
            height: 40,
            borderRadius: 20,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: selected ? c.primary : c.surfaceContainer,
            borderWidth: selected ? 0 : 2,
            borderColor: c.outlineVariant,
          }}>
          {selected && <Icon name="check-bold" size={20} color={c.onPrimary} />}
        </View>
      ) : leading ? (
        leading
      ) : tx.isInternalTransfer ? (
        <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: c.surfaceContainerHigh, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="swap-horizontal" size={20} color={c.textMuted} />
        </View>
      ) : (
        <CategoryIcon category={category} />
      )}
      <View style={{ flex: 1, minWidth: 0 }}>
        <AppText variant="label" numberOfLines={1}>
          {tx.counterparty}
        </AppText>
        <AppText variant="caption" muted numberOfLines={1}>
          {meta}
        </AppText>
      </View>
      <View style={{ alignItems: 'flex-end', gap: 2 }}>
        <AppText variant="label" color={tx.isInternalTransfer ? c.textMuted : isCredit ? c.credit : c.debit} style={{ fontVariant: ['tabular-nums'] }}>
          {formatEtb(tx.amount, { sign: tx.isInternalTransfer ? null : isCredit ? '+' : '-' })}
        </AppText>
        {tx.source === 'manual' && <Pill label={t('cash')} />}
      </View>
    </>
  );
  if (!onLongPress && selected === undefined) {
    return (
      <PressScale onPress={onPress} accessibilityLabel={label} style={boxStyle}>
        <View style={layoutStyle}>{body}</View>
      </PressScale>
    );
  }
  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      delayLongPress={350}
      accessibilityRole={selected !== undefined ? 'checkbox' : 'button'}
      accessibilityState={selected !== undefined ? { checked: selected } : undefined}
      accessibilityLabel={label}
      accessibilityHint={onLongPress ? t('exQuickActions') : undefined}
      style={({ pressed }) => [rowStyle, pressed && { transform: [{ scale: 0.98 }], opacity: 0.92 }]}>
      {body}
    </Pressable>
  );
}

/** Per-bank balance card (Stitch home): bank colour chip, balance and how many SMS were imported. */
export function BalanceCard({ account, hidden, smsCount, onPress }: { account: Account; hidden: boolean; smsCount?: number; onPress?: () => void }) {
  const c = useColors();
  const { t } = useT();
  const color = BANK_COLORS[account.bank] ?? BANK_COLORS.other;
  const amount = hidden ? '•••••' : formatEtb(account.balance);
  return (
    <PressScale
      onPress={onPress}
      accessibilityLabel={`${account.label} ${account.masked}: ${hidden ? '' : amount}${smsCount != null ? `, ${t('ui3SmsImportedN', { n: smsCount })}` : ''}`}
      style={{ flexGrow: 1, flexBasis: 140, minWidth: 130, backgroundColor: c.surfaceBright, borderRadius: radius.lg, borderWidth: 1, borderColor: c.outlineVariant, padding: space.md }}>
      <View style={{ gap: 6 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.xs }}>
          <View style={{ backgroundColor: color, borderRadius: radius.pill, paddingHorizontal: 8, paddingVertical: 2, flexShrink: 1 }}>
            <AppText variant="caption" color="#FFFFFF" style={{ fontSize: 11, fontWeight: '800' }} numberOfLines={1}>
              {account.label}
            </AppText>
          </View>
          <AppText variant="mono" muted style={{ fontSize: 11 }} numberOfLines={1}>
            {account.masked}
          </AppText>
        </View>
        <AppText variant="subtitle" style={{ fontVariant: ['tabular-nums'] }} numberOfLines={1} adjustsFontSizeToFit>
          {amount}
        </AppText>
        {smsCount != null && (
          <AppText variant="caption" muted numberOfLines={1}>
            {t('ui3SmsImportedN', { n: smsCount })}
          </AppText>
        )}
      </View>
    </PressScale>
  );
}
