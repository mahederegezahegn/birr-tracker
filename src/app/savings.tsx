import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';
import Animated, { Easing, interpolate, useAnimatedStyle, useReducedMotion, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';

import { formatEtb, parseEtbInput } from '@/data/money';
import { startOfDay } from '@/data/selectors';
import { actions, useApp } from '@/data/store';
import type { Santim, SavingsGoal } from '@/data/types';
import { useToday } from '@/data/useToday';
import { useT } from '@/i18n';
import { radius, space, useColors } from '@/theme';
import { ProgressRing, shortDate } from '@/ui/insightCards';
import { Screen, Sheet, toast } from '@/ui/layout';
import { Tilt3D } from '@/ui/motion';
import { AppText, Button, Card, Chip, EmptyState, Icon } from '@/ui/primitives';

const DAY = 24 * 60 * 60 * 1000;
const ICONS = ['🎯', '📱', '💻', '🏠', '🎓', '✈️', '🚗', '💍', '🎁', '🐄', '🏥', '☕'];
const toInput = (a: Santim) => (a % 100 === 0 ? String(a / 100) : (a / 100).toFixed(2));

/** Whole birr per day (rounded up) needed to reach the target by the deadline; null without one. */
const clockNow = () => Date.now();

function perDayToReach(goal: SavingsGoal, now: number): { perDay: Santim; late: boolean } | null {
  if (goal.deadline == null || goal.saved >= goal.target) return null;
  const days = Math.ceil((startOfDay(goal.deadline) - startOfDay(now)) / DAY);
  if (days <= 0) return { perDay: 0, late: true };
  return { perDay: Math.ceil((goal.target - goal.saved) / days / 100) * 100, late: false };
}

export default function SavingsScreen() {
  const c = useColors();
  const goals = useApp((s) => s.savingsGoals);
  const { t } = useT();
  const today = useToday();
  const [editing, setEditing] = useState<SavingsGoal | 'new' | null>(null);
  const [funding, setFunding] = useState<SavingsGoal | null>(null);
  const [burst, setBurst] = useState<{ id: string; n: number } | null>(null);

  const totals = useMemo(() => ({ saved: goals.reduce((a, g) => a + g.saved, 0), target: goals.reduce((a, g) => a + g.target, 0) }), [goals]);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- today: recompute after midnight
  const now = useMemo(() => clockNow(), [today]);

  const endCelebration = useCallback(() => setBurst(null), []);

  const onFunded = (goal: SavingsGoal, before: Santim) => {
    if (before < goal.target && goal.saved >= goal.target) {
      setBurst((b) => ({ id: goal.id, n: (b?.n ?? 0) + 1 }));
      toast(t('savingsCelebrate', { name: goal.name }));
    }
  };

  return (
    <Screen
      footer={goals.length > 0 ? <Button label={t('savingsNew')} icon="plus" onPress={() => setEditing('new')} /> : undefined}>
      {goals.length > 0 && (
        <Tilt3D>
          <View style={{ backgroundColor: c.heroBg, borderRadius: radius.xl, padding: space.lg, marginTop: space.md, flexDirection: 'row', alignItems: 'center', gap: space.lg }}>
            <ProgressRing ratio={totals.target ? totals.saved / totals.target : 0} size={84} thickness={9} color={c.accentPop} track="rgba(255,255,255,0.15)">
              <AppText variant="label" color={c.heroText}>
                {Math.min(100, Math.round((totals.saved / (totals.target || 1)) * 100))}%
              </AppText>
            </ProgressRing>
            <View style={{ flex: 1, gap: 2 }}>
              <AppText variant="caption" color={c.heroText} style={{ opacity: 0.8 }}>
                {t('savingsTotal')}
              </AppText>
              <AppText variant="headline" color={c.heroText} style={{ fontVariant: ['tabular-nums'] }}>
                {formatEtb(totals.saved)}
              </AppText>
              <AppText variant="caption" color={c.heroText} style={{ opacity: 0.8 }}>
                {`/ ${formatEtb(totals.target)}`}
              </AppText>
            </View>
          </View>
        </Tilt3D>
      )}

      {goals.length === 0 ? (
        <Card style={{ marginTop: space.lg }}>
          <EmptyState icon="piggy-bank-outline" title={t('savingsEmptyTitle')} body={t('savingsEmptyBody')}>
            <Button label={t('savingsNew')} icon="plus" onPress={() => setEditing('new')} />
          </EmptyState>
        </Card>
      ) : (
        <View style={{ gap: space.md, marginTop: space.lg }}>
          {goals.map((g, i) => (
            <Tilt3D key={g.id} delay={100 + i * 70}>
              <GoalCard goal={g} now={now} onEdit={() => setEditing(g)} onFund={() => setFunding(g)} burst={burst?.id === g.id ? burst.n : 0} onCelebrated={endCelebration} />
            </Tilt3D>
          ))}
        </View>
      )}

      <Sheet visible={editing != null} onClose={() => setEditing(null)} title={editing === 'new' ? t('savingsNew') : t('savingsEdit')}>
        {editing != null && <GoalForm goal={editing === 'new' ? null : editing} onDone={() => setEditing(null)} />}
      </Sheet>
      <Sheet visible={funding != null} onClose={() => setFunding(null)} title={funding?.name ?? ''}>
        {funding != null && (
          <MoneyForm
            goal={funding}
            onDone={(updated, before) => {
              setFunding(null);
              if (updated) onFunded(updated, before);
            }}
          />
        )}
      </Sheet>
    </Screen>
  );
}

function GoalCard({ goal, now, onEdit, onFund, burst, onCelebrated }: { goal: SavingsGoal; now: number; onEdit: () => void; onFund: () => void; burst: number; onCelebrated: () => void }) {
  const c = useColors();
  const { t, language } = useT();
  const ratio = goal.target > 0 ? goal.saved / goal.target : 0;
  const done = goal.saved >= goal.target;
  const plan = perDayToReach(goal, now);
  return (
    <Card style={{ gap: space.md, overflow: 'visible' }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
        <ProgressRing ratio={ratio} size={68} thickness={7} color={done ? c.success : c.primary}>
          <AppText style={{ fontSize: 24 }}>{goal.icon || '🎯'}</AppText>
        </ProgressRing>
        <View style={{ flex: 1, gap: 2 }}>
          <AppText variant="subtitle" numberOfLines={1}>
            {goal.name}
          </AppText>
          <AppText variant="label" style={{ fontVariant: ['tabular-nums'] }}>
            {t('savingsOf', { saved: formatEtb(goal.saved), target: formatEtb(goal.target) })}
          </AppText>
          <AppText variant="caption" muted>
            {done ? t('savingsReached') : t('savingsToGo', { amount: formatEtb(goal.target - goal.saved) })}
            {goal.deadline != null ? ` · ${t('savingsBy', { date: shortDate(goal.deadline, language) })}` : ''}
          </AppText>
        </View>
        <Pressable onPress={onEdit} accessibilityRole="button" accessibilityLabel={t('savingsEdit')} hitSlop={8} style={{ padding: 6 }}>
          <Icon name="pencil-outline" size={20} color={c.textMuted} />
        </Pressable>
      </View>
      {plan && (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: plan.late ? c.errorContainer : c.surfaceContainer, borderRadius: radius.md, padding: space.sm }}>
          <Icon name={plan.late ? 'calendar-alert' : 'calendar-arrow-right'} size={16} color={plan.late ? c.onErrorContainer : c.text} />
          <AppText variant="caption" color={plan.late ? c.onErrorContainer : c.text} style={{ fontVariant: ['tabular-nums'] }}>
            {plan.late ? t('savingsLate') : t('savingsPerDay', { amount: formatEtb(plan.perDay) })}
          </AppText>
        </View>
      )}
      <Button label={t('savingsAddMoney')} icon="plus-circle-outline" kind={done ? 'outline' : 'tonal'} compact onPress={onFund} />
      {burst > 0 && <Celebration key={burst} onDone={onCelebrated} />}
    </Card>
  );
}

// ---------------------------------------------------------------------------------------------
// Celebration: a short confetti burst plus a popping trophy, on the UI thread.

const CONFETTI = Array.from({ length: 22 }, (_, i) => ({
  angle: (i / 22) * Math.PI * 2 + (i % 3) * 0.2,
  dist: 70 + (i % 5) * 18,
  size: 6 + (i % 3) * 2,
  spin: (i % 2 ? 1 : -1) * (180 + (i % 4) * 90),
  round: i % 3 === 0,
}));

/** Unmounts itself (via onDone) after ~1.8s, whatever state the animations are in. */
function Celebration({ onDone }: { onDone: () => void }) {
  const c = useColors();
  const reduced = useReducedMotion();
  const pop = useSharedValue(0);
  useEffect(() => {
    pop.value = reduced ? 1 : withSpring(1, { damping: 8, stiffness: 160 });
  }, [pop, reduced]);
  useEffect(() => {
    const timer = setTimeout(onDone, 1800);
    return () => clearTimeout(timer);
  }, [onDone]);
  const trophy = useAnimatedStyle(() => ({ opacity: pop.value, transform: [{ scale: interpolate(pop.value, [0, 1], [0.3, 1]) }, { rotate: `${interpolate(pop.value, [0, 1], [-30, 0])}deg` }] }));
  const colors = [c.accentPop, c.primary, c.warning, c.error, c.success, '#2F6F8F'];
  return (
    <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' }}>
      {!reduced && CONFETTI.map((p, i) => <ConfettiPiece key={i} {...p} color={colors[i % colors.length]} />)}
      <Animated.View style={[{ backgroundColor: c.accentPop, borderRadius: 999, width: 64, height: 64, alignItems: 'center', justifyContent: 'center' }, trophy]}>
        <Icon name="trophy" size={34} color={c.onAccentPop} />
      </Animated.View>
    </View>
  );
}

function ConfettiPiece({ angle, dist, size, spin, round, color }: (typeof CONFETTI)[number] & { color: string }) {
  const p = useSharedValue(0);
  useEffect(() => {
    p.value = withTiming(1, { duration: 1400, easing: Easing.out(Easing.quad) });
  }, [p]);
  const style = useAnimatedStyle(() => ({
    opacity: interpolate(p.value, [0, 0.1, 0.75, 1], [0, 1, 1, 0]),
    transform: [
      { translateX: Math.cos(angle) * dist * p.value },
      // Up and out, then gravity pulls it down.
      { translateY: Math.sin(angle) * dist * p.value + 90 * p.value * p.value },
      { rotate: `${spin * p.value}deg` },
    ],
  }));
  return <Animated.View style={[{ position: 'absolute', width: size, height: round ? size : size * 1.8, borderRadius: round ? size : 2, backgroundColor: color }, style]} />;
}

// ---------------------------------------------------------------------------------------------
// Sheets

function AmountField({ value, onChange, label, placeholder, autoFocus }: { value: string; onChange: (v: string) => void; label: string; placeholder?: string; autoFocus?: boolean }) {
  const c = useColors();
  return (
    <View style={{ gap: 4 }}>
      <AppText variant="caption" muted>
        {label}
      </AppText>
      <TextInput
        value={value}
        onChangeText={onChange}
        keyboardType="decimal-pad"
        placeholder={placeholder}
        placeholderTextColor={c.textMuted}
        accessibilityLabel={label}
        autoFocus={autoFocus}
        style={{ backgroundColor: c.surfaceContainer, borderRadius: radius.md, padding: space.md, fontSize: 20, fontWeight: '700', color: c.text }}
      />
    </View>
  );
}

function GoalForm({ goal, onDone }: { goal: SavingsGoal | null; onDone: () => void }) {
  const c = useColors();
  const { t, language } = useT();
  const [name, setName] = useState(goal?.name ?? '');
  const [icon, setIcon] = useState(goal?.icon ?? ICONS[1]);
  const [target, setTarget] = useState(goal ? toInput(goal.target) : '');
  const [saved, setSaved] = useState('');
  const [deadline, setDeadline] = useState<number | null>(goal?.deadline ?? null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [base] = useState(() => startOfDay(Date.now()));
  const inMonths = (n: number) => {
    const d = new Date(base);
    return new Date(d.getFullYear(), d.getMonth() + n, d.getDate()).getTime();
  };
  const presets = [3, 6, 12].map((n) => ({ n, at: inMonths(n) }));
  const custom = deadline != null && !presets.some((p) => p.at === deadline);

  const submit = () => {
    const amount = parseEtbInput(target);
    if (!name.trim()) return toast(t('savingsNeedName'));
    if (!amount) return toast(t('enterAmount'));
    if (goal) actions.updateSavingsGoal(goal.id, { name, icon, target: amount, deadline });
    else actions.addSavingsGoal({ name, icon, target: amount, deadline, saved: parseEtbInput(saved) ?? 0 });
    onDone();
  };

  const remove = () => {
    if (!goal) return;
    if (!confirmDelete) return setConfirmDelete(true);
    actions.deleteSavingsGoal(goal.id);
    toast(t('savingsDeleted'));
    onDone();
  };

  return (
    <>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {ICONS.map((e) => (
          <Pressable
            key={e}
            onPress={() => setIcon(e)}
            accessibilityRole="button"
            accessibilityState={{ selected: icon === e }}
            style={{ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: icon === e ? c.secondaryContainer : c.surfaceContainer, borderWidth: icon === e ? 2 : 0, borderColor: c.primary }}>
            <AppText style={{ fontSize: 20 }}>{e}</AppText>
          </Pressable>
        ))}
      </View>
      <View style={{ gap: 4 }}>
        <AppText variant="caption" muted>
          {t('savingsName')}
        </AppText>
        <TextInput
          value={name}
          onChangeText={setName}
          placeholder={t('savingsNamePh')}
          placeholderTextColor={c.textMuted}
          accessibilityLabel={t('savingsName')}
          autoFocus={!goal}
          maxLength={40}
          style={{ backgroundColor: c.surfaceContainer, borderRadius: radius.md, padding: space.md, fontSize: 16, color: c.text }}
        />
      </View>
      <View style={{ flexDirection: 'row', gap: space.sm }}>
        <View style={{ flex: 1 }}>
          <AmountField value={target} onChange={setTarget} label={t('savingsTarget')} placeholder="20000" />
        </View>
        {!goal && (
          <View style={{ flex: 1 }}>
            <AmountField value={saved} onChange={setSaved} label={t('savingsAlready')} placeholder="0" />
          </View>
        )}
      </View>
      <View style={{ gap: 6 }}>
        <AppText variant="caption" muted>
          {t('savingsDeadline')}
        </AppText>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
          <Chip label={t('savingsNoDeadline')} selected={deadline == null} onPress={() => setDeadline(null)} />
          {custom && <Chip label={shortDate(deadline, language)} selected />}
          {presets.map((p) => (
            <Chip key={p.n} label={t('savingsMonthsN', { n: p.n })} selected={deadline === p.at} onPress={() => setDeadline(p.at)} />
          ))}
        </View>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
        {goal && <Button label={confirmDelete ? t('savingsDeleteConfirm') : t('savingsDelete')} kind="danger" icon="delete-outline" style={{ flexGrow: 1, flexBasis: 140 }} onPress={remove} />}
        <Button label={goal ? t('save') : t('savingsCreate')} icon="check" style={{ flexGrow: 2, flexBasis: 160 }} onPress={submit} />
      </View>
    </>
  );
}

function MoneyForm({ goal, onDone }: { goal: SavingsGoal; onDone: (updated: SavingsGoal | undefined, before: Santim) => void }) {
  const { t } = useT();
  const [text, setText] = useState('');
  const [now] = useState(() => Date.now());
  const plan = perDayToReach(goal, now);
  const quick = [...new Set([plan && !plan.late ? plan.perDay : 0, 10_000, 50_000, 100_000, goal.target - goal.saved].filter((v) => v > 0))].slice(0, 4);

  const apply = (sign: 1 | -1) => {
    const amount = parseEtbInput(text);
    if (!amount) return toast(t('enterAmount'));
    const before = goal.saved;
    const updated = actions.addToSavings(goal.id, sign * amount);
    toast(t(sign > 0 ? 'savingsAdded' : 'savingsTookOut', { amount: formatEtb(amount), name: goal.name }));
    onDone(updated, before);
  };

  return (
    <>
      <AppText variant="caption" muted style={{ fontVariant: ['tabular-nums'] }}>
        {t('savingsOf', { saved: formatEtb(goal.saved), target: formatEtb(goal.target) })}
      </AppText>
      <AmountField value={text} onChange={setText} label={t('savingsAmount')} placeholder="500" autoFocus />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
        {quick.map((v) => (
          <Chip key={v} label={formatEtb(v)} selected={parseEtbInput(text) === v} onPress={() => setText(toInput(v))} />
        ))}
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
        {goal.saved > 0 && <Button label={t('savingsTakeOut')} kind="outline" icon="minus" style={{ flexGrow: 1, flexBasis: 120 }} onPress={() => apply(-1)} />}
        <Button label={t('savingsAddMoney')} icon="plus" style={{ flexGrow: 2, flexBasis: 160 }} onPress={() => apply(1)} />
      </View>
    </>
  );
}
