import { useMemo, useState } from 'react';
import { View } from 'react-native';

import { paydayDay } from '@/data/income';
import { computeInsights } from '@/data/insights';
import { formatCompact, formatEtb } from '@/data/money';
import { billsSummary, recurringPayments } from '@/data/recurring';
import { currentMonth, inMonth, isSpending, monthSummary, monthlyTrend, shiftMonth, spendingByCategory, sum, topMerchants } from '@/data/selectors';
import { useAppState } from '@/data/store';
import type { AppState } from '@/data/types';
import { useToday } from '@/data/useToday';
import { monthLabel, useT } from '@/i18n';
import { radius, space, useColors } from '@/theme';
import { Bars, Donut } from '@/ui/charts';
import { go, shortDate } from '@/ui/insightCards';
import { Screen } from '@/ui/layout';
import { Tilt3D } from '@/ui/motion';
import { AppText, Card, EmptyState, FadeIn, Icon, IconButton, ProgressBar, type IconName } from '@/ui/primitives';

function EntryCard({ icon, title, subtitle, onPress, delay }: { icon: IconName; title: string; subtitle: string; onPress: () => void; delay: number }) {
  const c = useColors();
  return (
    <Tilt3D delay={delay} style={{ flex: 1 }}>
      <Card onPress={onPress} style={{ flex: 1, gap: space.sm, padding: space.md }}>
        <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: c.accentPop, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name={icon} size={20} color={c.onAccentPop} />
        </View>
        <AppText variant="label" numberOfLines={2}>
          {title}
        </AppText>
        <AppText variant="caption" muted numberOfLines={2}>
          {subtitle}
        </AppText>
      </Card>
    </Tilt3D>
  );
}

/** Bills due this month and the payday day, as of now (for the entry cards). */
function planEntries(s: AppState, now = Date.now()) {
  return { billsDue: billsSummary(recurringPayments(s, now), now).dueCount, payday: paydayDay(s, now) };
}

export default function ReportsScreen() {
  const c = useColors();
  const s = useAppState();
  const { t, language, categoryName } = useT();
  const [month, setMonth] = useState(currentMonth());
  const isCurrent = month.year === currentMonth().year && month.month === currentMonth().month;

  const data = useMemo(() => {
    const byCat = spendingByCategory(s, month);
    // Show the top 4 categories and fold the rest into "Other".
    const top = byCat.slice(0, 4);
    const rest = byCat.slice(4).reduce((a, x) => a + x.amount, 0);
    const slices = [
      ...top.map((x, i) => ({ label: categoryName(x.category), value: x.amount, color: c.chart[i], share: x.share })),
      ...(rest > 0 ? [{ label: categoryName(s.categories.find((x) => x.id === 'other')), value: rest, color: c.chart[4], share: rest / (sum(inMonth(s.transactions, month).filter(isSpending)) || 1) }] : []),
    ];
    const trend = monthlyTrend(s, month, 6);
    const byBank = s.accounts.map((a) => ({
      account: a,
      amount: sum(inMonth(s.transactions, month).filter((x) => isSpending(x) && x.accountId === a.id)),
    }));
    const totalBank = byBank.reduce((a, x) => a + x.amount, 0) || 1;
    return { summary: monthSummary(s, month), slices, trend, merchants: topMerchants(s, month, 5), byBank, totalBank };
  }, [s, month, c.chart, categoryName]);

  const avg = data.trend.reduce((a, x) => a + x.spent, 0) / data.trend.length;

  const todayKey = useToday();
  const insights = useMemo(() => {
    const locale = language === 'am' ? 'am-ET' : 'en-US';
    return computeInsights(s, month, {
      money: (a) => formatEtb(Math.round(a / 100) * 100),
      categoryName: (id) => categoryName(s.categories.find((x) => x.id === id)) || id,
      monthName: (m) => monthLabel(m.year, m.month, language, 'short'),
      weekdayName: (d) => new Date(2026, 10, 1 + d).toLocaleDateString(locale, { weekday: 'long' }), // 1 Nov 2026 is a Sunday
      date: (at) => shortDate(at, language),
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- todayKey: recompute after midnight
  }, [s, month, language, categoryName, todayKey]);

  // eslint-disable-next-line react-hooks/exhaustive-deps -- todayKey: recompute after midnight
  const plan = useMemo(() => planEntries(s), [s, todayKey]);

  return (
    <Screen>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: space.sm }}>
        <AppText variant="headline">{t('reports')}</AppText>
        <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: c.surfaceContainer, borderRadius: radius.pill }}>
          <IconButton icon="chevron-left" label="Previous month" onPress={() => setMonth(shiftMonth(month, -1))} />
          <AppText variant="label" style={{ minWidth: 92, textAlign: 'center' }}>
            {monthLabel(month.year, month.month, language, 'short')} {month.year}
          </AppText>
          <IconButton icon="chevron-right" label="Next month" onPress={() => !isCurrent && setMonth(shiftMonth(month, 1))} color={isCurrent ? c.outlineVariant : undefined} />
        </View>
      </View>

      <View style={{ flexDirection: 'row', gap: space.sm, marginTop: space.md }}>
        <Card style={{ flex: 1 }}>
          <AppText variant="caption" muted>
            {t('income')}
          </AppText>
          <AppText variant="title" color={c.credit} style={{ fontVariant: ['tabular-nums'] }}>
            +{formatEtb(data.summary.income)}
          </AppText>
        </Card>
        <Card style={{ flex: 1 }}>
          <AppText variant="caption" muted>
            {t('expenses')}
          </AppText>
          <AppText variant="title" style={{ fontVariant: ['tabular-nums'] }}>
            -{formatEtb(data.summary.spent)}
          </AppText>
        </Card>
      </View>

      <AppText variant="title" style={{ marginTop: space.lg, marginBottom: space.sm }}>
        {t('insightsTitle')}
      </AppText>
      <Card style={{ gap: space.md }}>
        {insights.length === 0 ? (
          <AppText variant="caption" muted>
            {t('insightsEmpty')}
          </AppText>
        ) : (
          insights.map((ins, i) => (
            <FadeIn key={ins.id} delay={i * 60} style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
              <View
                style={{
                  width: 34,
                  height: 34,
                  borderRadius: 17,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: ins.tone === 'good' ? c.secondaryContainer : ins.tone === 'warn' ? c.warningContainer : c.surfaceContainer,
                }}>
                <Icon name={ins.icon} size={18} color={ins.tone === 'good' ? c.onSecondaryContainer : ins.tone === 'warn' ? c.onWarningContainer : c.text} />
              </View>
              <AppText variant="body" style={{ flex: 1 }}>
                {t(ins.key, ins.vars)}
              </AppText>
            </FadeIn>
          ))
        )}
      </Card>

      <AppText variant="title" style={{ marginTop: space.lg, marginBottom: space.sm }}>
        {t('planAhead')}
      </AppText>
      <View style={{ flexDirection: 'row', gap: space.sm }}>
        <EntryCard icon="calendar-clock" title={t('billsTitle')} subtitle={plan.billsDue > 0 ? t('entryBillsSub', { n: plan.billsDue }) : t('entryBillsNone')} onPress={() => go('/bills')} delay={0} />
        <EntryCard icon="piggy-bank-outline" title={t('savingsTitle')} subtitle={s.savingsGoals.length ? t('entrySavingsSub', { n: s.savingsGoals.length }) : t('entrySavingsNone')} onPress={() => go('/savings')} delay={70} />
        <EntryCard icon="cash-clock" title={t('planningTitle')} subtitle={plan.payday != null ? t('entryPaydayDay', { day: plan.payday }) : t('entryPaydayUnknown')} onPress={() => go('/planning')} delay={140} />
      </View>

      <Card style={{ marginTop: space.md, gap: space.md }}>
        <AppText variant="subtitle">{t('spendingByCategory')}</AppText>
        {data.slices.length === 0 ? (
          <EmptyState icon="chart-donut" title={t('noSpending')} />
        ) : (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.lg }}>
            <Donut slices={data.slices} size={130} centerTop="ETB" centerBottom={formatCompact(data.summary.spent)} />
            <View style={{ flex: 1, gap: 8 }}>
              {data.slices.map((sl) => (
                <View key={sl.label} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: sl.color }} />
                  <AppText variant="caption" style={{ flex: 1 }} numberOfLines={1}>
                    {sl.label}
                  </AppText>
                  <AppText variant="caption" muted style={{ fontVariant: ['tabular-nums'] }}>
                    {Math.round(sl.share * 100)}%
                  </AppText>
                </View>
              ))}
            </View>
          </View>
        )}
      </Card>

      <Card style={{ marginTop: space.md, gap: space.md }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <AppText variant="subtitle">{t('sixMonthTrend')}</AppText>
          <AppText variant="caption" muted>
            {t('avg', { v: formatCompact(avg) })}
          </AppText>
        </View>
        <Bars data={data.trend.map((x) => ({ label: monthLabel(x.month.year, x.month.month, language, 'short'), value: x.spent, valueLabel: formatEtb(x.spent) }))} />
      </Card>

      <AppText variant="title" style={{ marginTop: space.lg, marginBottom: space.sm }}>
        {t('topMerchants')}
      </AppText>
      <Card style={{ paddingVertical: space.sm }}>
        {data.merchants.map((m, i) => (
          <View key={m.name} style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 10, borderTopWidth: i ? 1 : 0, borderTopColor: c.outlineVariant }}>
            <AppText variant="label">{m.name}</AppText>
            <AppText variant="label" style={{ fontVariant: ['tabular-nums'] }}>
              {formatEtb(m.amount)}
            </AppText>
          </View>
        ))}
      </Card>

      <AppText variant="title" style={{ marginTop: space.lg, marginBottom: space.sm }}>
        {t('byBank')}
      </AppText>
      <Card style={{ gap: space.md }}>
        {data.byBank.map((b) => (
          <View key={b.account.id} style={{ gap: 6 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <AppText variant="label">{b.account.label}</AppText>
              <AppText variant="caption" muted style={{ fontVariant: ['tabular-nums'] }}>
                {formatEtb(b.amount)} ({Math.round((b.amount / data.totalBank) * 100)}%)
              </AppText>
            </View>
            <ProgressBar ratio={b.amount / data.totalBank} height={6} />
          </View>
        ))}
      </Card>
    </Screen>
  );
}
