import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, TextInput, View } from 'react-native';

import { formatEtb, parseEtbInput } from '@/data/money';
import { budgetStatuses, currentMonth, dailyBudget, suggestBudgetSplitWithSource, type BudgetSplitSource } from '@/data/selectors';
import { actions, useAppState } from '@/data/store';
import type { AppState, Santim } from '@/data/types';
import { useLock } from '@/features/lock';
import { useToday } from '@/data/useToday';
import { useT, type StringKey } from '@/i18n';
import { radius, space, useColors } from '@/theme';
import { CategoryIcon, DailySummaryRow } from '@/ui/finance';
import { GoalSheet } from '@/ui/GoalSheet';
import { Screen, Sheet, toast } from '@/ui/layout';
import { AppText, Button, Card, Chip, FadeIn, Icon, Pill, ProgressBar, levelColor } from '@/ui/primitives';

const SPLIT_MESSAGE: Record<BudgetSplitSource, StringKey> = {
  history: 'splitFromHistory',
  scaled: 'splitScaled',
  default: 'splitDefault',
};

/** Sets the overall budget and splits it over categories; returns the toast text. */
function applySplit(s: AppState, total: Santim, t: (key: StringKey, vars?: Record<string, string | number>) => string) {
  const { parts, source } = suggestBudgetSplitWithSource(s, total);
  actions.applyBudgetSplit(total, parts);
  return t(SPLIT_MESSAGE[source], { n: parts.length });
}

export default function BudgetsScreen() {
  const c = useColors();
  const s = useAppState();
  const { t, categoryName } = useT();
  const params = useLocalSearchParams<{ goal?: string }>();
  const [editing, setEditing] = useState<{ categoryId: string | null; id?: string } | null>(null);
  const [amountText, setAmountText] = useState('');
  const [goalOpen, setGoalOpen] = useState(false);

  // Modals draw above the PIN overlay, so keep sheets hidden while the app is locked.
  const { locked } = useLock();
  const covered = locked && s.demoPin != null && s.settings.onboarded;

  // Opened from the morning notification (/budgets?goal=1): show the goal sheet once, after unlock.
  const openFromLink = params.goal === '1' && !covered;
  if (openFromLink && !goalOpen) setGoalOpen(true);
  useEffect(() => {
    if (openFromLink && goalOpen) router.setParams({ goal: undefined });
  }, [openFromLink, goalOpen]);

  const statuses = useMemo(() => budgetStatuses(s, currentMonth()), [s]);
  const todayKey = useToday();
  // eslint-disable-next-line react-hooks/exhaustive-deps -- todayKey: recompute after midnight
  const daily = useMemo(() => dailyBudget(s), [s, todayKey]);
  const overall = statuses.find((x) => x.budget.categoryId === null);
  const perCategory = statuses.filter((x) => x.budget.categoryId !== null).sort((a, b) => b.ratio - a.ratio);
  const expenseCategories = s.categories.filter((x) => x.kind === 'expense' && x.id !== 'internal');

  const limitText = (limit?: Santim) => (limit == null ? '' : limit % 100 === 0 ? String(limit / 100) : (limit / 100).toFixed(2));

  /** Opens the limit editor for a category (null = overall), prefilled with its current limit. */
  const open = (categoryId: string | null) => {
    const existing = s.budgets.find((b) => b.categoryId === categoryId);
    setEditing({ categoryId, id: existing?.id });
    setAmountText(limitText(existing?.limit));
  };

  const save = () => {
    const limit = parseEtbInput(amountText);
    if (!editing || !limit) return toast(t('enterAmount'));
    if (editing.categoryId === null) {
      const categoryBudgets = s.budgets.filter((b) => b.categoryId !== null);
      const oldTotal = overall?.budget.limit;
      if (categoryBudgets.length === 0) {
        // Nothing set per category yet: split the new total from spending history (or defaults).
        toast(applySplit(s, limit, t));
      } else if (oldTotal && oldTotal !== limit) {
        // Keep the user's own category limits in proportion: scale each by new / old total
        // (never inflate a single category up to the whole monthly budget).
        const parts = categoryBudgets.map((b) => ({ categoryId: b.categoryId as string, limit: Math.max(100, Math.round((b.limit * limit) / oldTotal / 100) * 100) }));
        actions.applyBudgetSplit(limit, parts);
        toast(t('splitScaled', { n: parts.length }));
      } else {
        // Same total, or the first overall budget next to existing category limits: leave those alone.
        actions.upsertBudget(null, limit);
        toast(t('saved'));
      }
    } else {
      actions.upsertBudget(editing.categoryId, limit);
      toast(t('saved'));
    }
    setEditing(null);
  };

  /** Ignores the current category limits and splits the overall budget by recent spending. */
  const resplit = () => {
    if (!overall) return;
    toast(applySplit({ ...s, budgets: [] }, overall.budget.limit, t));
  };

  const newLimitCategory = expenseCategories.find((x) => !s.budgets.some((b) => b.categoryId === x.id)) ?? expenseCategories[0];
  const dailyHint = daily ? (daily.custom ? t('customGoalHint') : daily.monthLimit > 0 ? t('dailyBudgetHint') : null) : null;

  return (
    <Screen>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.sm, marginTop: space.sm }}>
        <AppText variant="headline" style={{ flexShrink: 1 }} numberOfLines={1} adjustsFontSizeToFit>
          {t('monthlyBudgets')}
        </AppText>
        {newLimitCategory && <Button label={t('newLimit')} icon="plus" compact onPress={() => open(newLimitCategory.id)} />}
      </View>

      <FadeIn style={{ marginTop: space.md, gap: space.sm }}>
        <DailySummaryRow daily={daily} onSetBudget={() => open(null)} onAdjustGoal={() => setGoalOpen(true)} />
        {dailyHint && (
          <View style={{ flexDirection: 'row', gap: space.xs, paddingHorizontal: 4 }}>
            <Icon name="information-outline" size={14} color={c.textMuted} style={{ marginTop: 1 }} />
            <AppText variant="caption" muted style={{ flex: 1 }}>
              {dailyHint}
            </AppText>
          </View>
        )}
      </FadeIn>

      <Card tone="container" style={{ marginTop: space.md, gap: space.sm }}>
        <Pressable
          onPress={() => open(null)}
          accessibilityRole="button"
          accessibilityLabel={`${t('totalMonthlyLimit')}: ${overall ? `${formatEtb(overall.spent)} / ${formatEtb(overall.budget.limit)}` : t('noBudget')}`}
          style={({ pressed }) => [{ gap: space.sm }, pressed && { opacity: 0.85 }]}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: space.sm }}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <AppText variant="caption" muted numberOfLines={1}>
                {t('totalMonthlyLimit')}
              </AppText>
              <AppText variant="title" style={{ fontVariant: ['tabular-nums'] }} numberOfLines={1} adjustsFontSizeToFit>
                {overall ? `${formatEtb(overall.spent)} / ${formatEtb(overall.budget.limit).replace('ETB ', '')}` : t('noBudget')}
              </AppText>
            </View>
            {overall ? (
              <Pill tone={overall.level === 'over' ? 'error' : overall.level === 'near' ? 'warning' : 'success'} label={`${Math.round(overall.ratio * 100)}%`} />
            ) : (
              <Icon name="chevron-right" size={20} color={c.textMuted} />
            )}
          </View>
          {overall && <ProgressBar ratio={overall.ratio} color={levelColor(c, overall.level)} />}
        </Pressable>
        {overall && (
          <View style={{ gap: space.xs, marginTop: space.xs }}>
            <Button label={t('resplit')} icon="chart-donut" kind="tonal" compact onPress={resplit} style={{ alignSelf: 'flex-start' }} />
            <AppText variant="caption" muted>
              {t('resplitHint')}
            </AppText>
          </View>
        )}
      </Card>

      <View style={{ gap: space.md, marginTop: space.lg }}>
        {perCategory.map((b) => {
          const color = levelColor(c, b.level);
          const remaining = b.budget.limit - b.spent;
          return (
            <Card key={b.budget.id} onPress={() => open(b.budget.categoryId)} style={[{ gap: space.sm }, b.level !== 'ok' && { borderColor: color, borderWidth: 1.5 }]}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
                {b.level === 'ok' ? <CategoryIcon category={b.category} size={28} /> : <Icon name={b.level === 'over' ? 'alert-circle-outline' : 'alert-outline'} color={color} />}
                <AppText variant="label" style={{ flex: 1, minWidth: 0 }} numberOfLines={1}>
                  {categoryName(b.category)}
                </AppText>
                {b.level === 'over' && <Pill tone="error" label={`${Math.round(b.ratio * 100)}% · ${t('overLimit')}`} />}
                {b.level === 'near' && <Pill tone="warning" label={`${Math.round(b.ratio * 100)}% · ${t('nearLimit')}`} />}
                {b.level === 'ok' && (
                  <AppText variant="caption" muted>
                    {Math.round(b.ratio * 100)}%
                  </AppText>
                )}
              </View>
              <ProgressBar ratio={b.ratio} color={color} />
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', flexWrap: 'wrap', columnGap: space.sm }}>
                <AppText variant="caption" muted style={{ fontVariant: ['tabular-nums'] }} numberOfLines={1}>
                  {formatEtb(b.spent)} / {formatEtb(b.budget.limit).replace('ETB ', '')}
                </AppText>
                <AppText variant="caption" color={remaining < 0 ? c.error : c.textMuted} style={{ fontVariant: ['tabular-nums'] }} numberOfLines={1}>
                  {remaining < 0 ? `+${formatEtb(-remaining)} ${t('over')}` : `${formatEtb(remaining)} ${t('left')}`}
                </AppText>
              </View>
            </Card>
          );
        })}
      </View>

      <Sheet visible={!!editing && !covered} onClose={() => setEditing(null)} title={t('setBudget')}>
        <AppText variant="caption" muted>
          {t('category')}
        </AppText>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm }}>
          <Chip label={t('overall')} selected={editing?.categoryId === null} onPress={() => open(null)} />
          {expenseCategories.map((cat) => (
            <Chip key={cat.id} label={categoryName(cat)} selected={editing?.categoryId === cat.id} onPress={() => open(cat.id)} />
          ))}
        </ScrollView>
        <AppText variant="caption" muted>
          {t('monthlyLimit')}
        </AppText>
        <TextInput
          value={amountText}
          onChangeText={setAmountText}
          keyboardType="decimal-pad"
          placeholder="3,000"
          placeholderTextColor={c.textMuted}
          accessibilityLabel={t('monthlyLimit')}
          onSubmitEditing={save}
          style={{ backgroundColor: c.surfaceContainer, borderRadius: radius.md, padding: space.md, fontSize: 22, fontWeight: '700', color: c.text }}
        />
        {editing?.categoryId === null && (
          <AppText variant="caption" muted>
            {t('overallSplitHint')}
          </AppText>
        )}
        <View style={{ flexDirection: 'row', gap: space.sm }}>
          {editing?.id && (
            <Button
              label={t('delete')}
              kind="danger"
              style={{ flex: 1 }}
              onPress={() => {
                actions.deleteBudget(editing.id!);
                setEditing(null);
              }}
            />
          )}
          <Button label={t('save')} style={{ flex: 2 }} onPress={save} />
        </View>
      </Sheet>

      <GoalSheet visible={goalOpen && !covered} onClose={() => setGoalOpen(false)} daily={daily} />
    </Screen>
  );
}
