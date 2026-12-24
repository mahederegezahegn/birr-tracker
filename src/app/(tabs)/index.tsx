import { router } from 'expo-router';
import { useMemo, useState, type ReactNode } from 'react';
import { View } from 'react-native';

import { formatEtb } from '@/data/money';
import { budgetStatuses, currentMonth, dailyBudget, monthSummary, spentToday } from '@/data/selectors';
import { actions, useAppState } from '@/data/store';
import { useLock } from '@/features/lock';
import { reconcile } from '@/import/reconcile';
import { useToday } from '@/data/useToday';
import { monthLabel, useT } from '@/i18n';
import { radius, space, useColors } from '@/theme';
import { BankAvatar } from '@/ui/expense';
import { BalanceCard, DailyBudgetCard, TransactionRow } from '@/ui/finance';
import { GoalSheet } from '@/ui/GoalSheet';
import { PaydayChip, SavingsCard, UpcomingBillsCard } from '@/ui/insightCards';
import { Columns, Screen, useResponsive } from '@/ui/layout';
import { Tilt3D } from '@/ui/motion';
import { AppText, Banner, Button, EmptyState, FadeIn, Icon, IconButton } from '@/ui/primitives';

const DAY = 24 * 60 * 60 * 1000;
const TODAY_SMS_ROWS = 5;
const RECENT_ROWS = 5;

function StatTile({ icon, label, value, color }: { icon: 'arrow-down-left' | 'arrow-up-right'; label: string; value: string; color: string }) {
  const c = useColors();
  return (
    <View style={{ flex: 1, minWidth: 0, backgroundColor: c.surfaceBright, borderRadius: radius.lg, borderWidth: 1, borderColor: c.outlineVariant, padding: space.md, gap: 4 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: color + '22', alignItems: 'center', justifyContent: 'center' }}>
          <Icon name={icon} size={14} color={color} />
        </View>
        <AppText variant="caption" muted numberOfLines={1}>
          {label}
        </AppText>
      </View>
      <AppText variant="subtitle" numberOfLines={1} adjustsFontSizeToFit style={{ fontVariant: ['tabular-nums'] }}>
        {value}
      </AppText>
    </View>
  );
}

function SectionTitle({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: space.lg, marginBottom: space.sm, gap: space.sm }}>
      <AppText variant="title" style={{ flexShrink: 1 }} numberOfLines={1}>
        {title}
      </AppText>
      {children && <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.xs }}>{children}</View>}
    </View>
  );
}

/** Small lime pill ("4 new"). */
function CountChip({ label }: { label: string }) {
  const c = useColors();
  return (
    <View style={{ backgroundColor: c.accentPop, borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 3 }}>
      <AppText variant="caption" color={c.onAccentPop} style={{ fontSize: 11, fontWeight: '800' }}>
        {label}
      </AppText>
    </View>
  );
}

export default function HomeScreen() {
  const c = useColors();
  const s = useAppState();
  const { t, language, categoryName } = useT();
  const { compact } = useResponsive();
  const month = currentMonth();
  const [goalOpen, setGoalOpen] = useState(false);
  // Modals draw above the PIN overlay, so keep the sheet hidden while the app is locked.
  const { locked } = useLock();
  const covered = locked && s.demoPin != null && s.settings.onboarded;

  const todayKey = useToday();
  const { summary, today, daily, alerts, todaySms, smsByAccount } = useMemo(() => {
    const statuses = budgetStatuses(s, month);
    const [y, m, d] = todayKey.split('-').map(Number);
    const start = new Date(y, m - 1, d).getTime();
    const counts = new Map<string, number>();
    for (const tx of s.transactions) if (tx.source === 'sms' && tx.accountId) counts.set(tx.accountId, (counts.get(tx.accountId) ?? 0) + 1);
    return {
      summary: monthSummary(s, month),
      today: spentToday(s),
      daily: dailyBudget(s),
      alerts: statuses.filter((b) => b.category && b.level !== 'ok').sort((a, b) => b.ratio - a.ratio),
      todaySms: s.transactions.filter((tx) => tx.source === 'sms' && tx.occurredAt >= start && tx.occurredAt < start + DAY),
      smsByAccount: counts,
    };
    // month and "today" are derived from now; recompute when data or the day changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s, todayKey]);

  const hidden = s.settings.hideBalances;
  const newSms = todaySms.filter((tx) => tx.occurredAt > (s.settings.smsSeenAt ?? 0)).length;
  const shownToday = new Set(todaySms.slice(0, TODAY_SMS_ROWS).map((tx) => tx.id));
  const recent = s.transactions.filter((tx) => !shownToday.has(tx.id)).slice(0, RECENT_ROWS);
  const openTx = (id: string) => router.push({ pathname: '/transaction/[id]', params: { id } });
  const catOf = (id: string) => s.categories.find((x) => x.id === id);
  const accOf = (id: string | null) => (id ? s.accounts.find((a) => a.id === id) : undefined);

  if (s.transactions.length === 0) {
    return (
      <Screen>
        <FadeIn>
          <EmptyState icon="message-text-outline" title={t('noTransactionsTitle')} body={t('noTransactionsBody')}>
            <Button label={t('scanInbox')} icon="refresh" onPress={() => reconcile({ full: true })} style={{ alignSelf: 'stretch' }} />
            <Button label={t('addCashExpense')} kind="outline" onPress={() => router.push('/add-cash')} style={{ alignSelf: 'stretch' }} />
          </EmptyState>
        </FadeIn>
      </Screen>
    );
  }

  const overview = (
    <View style={{ marginTop: space.sm }}>
      <AppText variant="caption" muted style={{ marginBottom: space.sm, marginLeft: 2 }}>
        {monthLabel(month.year, month.month, language)}
      </AppText>
      <Tilt3D from={18}>
        <DailyBudgetCard
          daily={daily}
          spentToday={today}
          compact={compact}
          smsToday={todaySms.length}
          onSetBudget={() => router.push('/budgets')}
          onAdjustGoal={() => setGoalOpen(true)}
        />
      </Tilt3D>

      <FadeIn delay={80}>
        {/* Attention */}
        {(s.reviews.length > 0 || alerts.length > 0) && (
          <View style={{ gap: space.sm, marginTop: space.md }}>
            {s.reviews.length > 0 && (
              <Banner tone="warning" icon="message-alert-outline" title={t('needReview', { n: s.reviews.length })} subtitle={t('needReviewHint')} onPress={() => router.push('/review')} />
            )}
            {alerts.length > 0 && (
              <Banner
                tone="error"
                icon="alert-outline"
                title={alerts.map((a) => `${categoryName(a.category)} ${Math.round(a.ratio * 100)}%`).join(' · ')}
                onPress={() => router.push('/budgets')}
              />
            )}
          </View>
        )}

        {/* Income vs expense this month */}
        <View style={{ flexDirection: 'row', gap: space.sm, marginTop: space.md }}>
          <StatTile icon="arrow-down-left" label={t('income')} value={`+${formatEtb(summary.income)}`} color={c.credit} />
          <StatTile icon="arrow-up-right" label={t('expense')} value={`-${formatEtb(summary.spent)}`} color={c.error} />
        </View>

        {/* Balances per bank */}
        {s.accounts.length > 0 && (
          <>
            <SectionTitle title={t('ui3Banks')}>
              <IconButton icon={hidden ? 'eye-off-outline' : 'eye-outline'} label={hidden ? 'Show amounts' : 'Hide amounts'} onPress={() => actions.updateSettings({ hideBalances: !hidden })} />
            </SectionTitle>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
              {s.accounts.map((a) => (
                <BalanceCard key={a.id} account={a} hidden={hidden} smsCount={smsByAccount.get(a.id) ?? 0} onPress={() => router.push('/activity')} />
              ))}
            </View>
          </>
        )}

        {/* Planning: payday, bills due, savings (each hides itself when there is nothing to show) */}
        <View style={{ gap: space.sm, marginTop: space.md }}>
          <PaydayChip />
          <UpcomingBillsCard />
          <SavingsCard />
        </View>
      </FadeIn>
    </View>
  );

  const activity = (
    <FadeIn delay={140} style={{ marginTop: space.sm }}>
      {/* Today's SMS */}
      <SectionTitle title={t('ui3TodaysSms')}>
        {todaySms.length > 0 && <CountChip label={newSms > 0 ? t('ui3NewN', { n: newSms }) : t('ui3SmsTodayN', { n: todaySms.length })} />}
      </SectionTitle>
      {todaySms.length === 0 ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, backgroundColor: c.surfaceContainer, borderRadius: radius.lg, padding: space.md }}>
          <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: c.surfaceBright, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="message-text-clock-outline" size={20} color={c.textMuted} />
          </View>
          <AppText variant="caption" muted style={{ flex: 1 }}>
            {t('ui3NoSmsToday')}
          </AppText>
        </View>
      ) : (
        <View style={{ gap: space.sm }}>
          {todaySms.slice(0, TODAY_SMS_ROWS).map((tx) => (
            <TransactionRow key={tx.id} tx={tx} category={catOf(tx.categoryId)} account={accOf(tx.accountId)} leading={<BankAvatar account={accOf(tx.accountId)} />} onPress={() => openTx(tx.id)} />
          ))}
        </View>
      )}

      {/* Recent activity (everything else) */}
      <SectionTitle title={t('recentActivity')}>
        <Button label={t('addCash')} icon="plus" compact kind="tonal" onPress={() => router.push('/add-cash')} />
        <Button label={t('seeAll')} kind="text" compact onPress={() => router.push('/activity')} />
      </SectionTitle>
      <View style={{ gap: space.sm }}>
        {recent.map((tx) => (
          <TransactionRow key={tx.id} tx={tx} category={catOf(tx.categoryId)} account={accOf(tx.accountId)} onPress={() => openTx(tx.id)} />
        ))}
      </View>
    </FadeIn>
  );

  return (
    <Screen allowWide>
      <Columns left={overview} right={activity} />
      <GoalSheet visible={goalOpen && !covered} onClose={() => setGoalOpen(false)} daily={daily} />
    </Screen>
  );
}
