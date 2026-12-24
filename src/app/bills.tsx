import { useMemo } from 'react';
import { View } from 'react-native';

import { formatEtb } from '@/data/money';
import { billsSummary, dismissedRecurring, recurringPayments, type RecurringPayment } from '@/data/recurring';
import { actions, useAppState } from '@/data/store';
import type { AppState } from '@/data/types';
import { useToday } from '@/data/useToday';
import { useT } from '@/i18n';
import { radius, space, useColors } from '@/theme';
import { CategoryIcon } from '@/ui/finance';
import { billStatusKey, billTone, shortDate } from '@/ui/insightCards';
import { Screen, toast } from '@/ui/layout';
import { Tilt3D } from '@/ui/motion';
import { AppText, Button, Card, EmptyState, Pill } from '@/ui/primitives';

function billsData(s: AppState, now = Date.now()) {
  const bills = recurringPayments(s, now);
  return { bills, summary: billsSummary(bills, now), hidden: dismissedRecurring(s).length };
}

/** Bills & subscriptions: recurring payments detected from the SMS history. */
export default function BillsScreen() {
  const c = useColors();
  const s = useAppState();
  const { t, language } = useT();
  const today = useToday();

  // eslint-disable-next-line react-hooks/exhaustive-deps -- today: recompute after midnight
  const data = useMemo(() => billsData(s), [s, today]);

  const weekday = (d: number) => new Date(2026, 10, 1 + d).toLocaleDateString(language === 'am' ? 'am-ET' : 'en-US', { weekday: 'long' }); // 1 Nov 2026 is a Sunday

  const dismiss = (b: RecurringPayment) => {
    actions.dismissRecurring(b.key);
    toast(t('billHidden', { name: b.name }));
  };

  return (
    <Screen>
      <Tilt3D>
        <View style={{ backgroundColor: c.heroBg, borderRadius: radius.xl, padding: space.lg, gap: space.xs, marginTop: space.md }}>
          <AppText variant="caption" color={c.heroText} style={{ opacity: 0.8 }}>
            {t('billsDueThisMonth')}
          </AppText>
          <AppText variant="display" color={c.heroText} style={{ fontVariant: ['tabular-nums'] }}>
            {formatEtb(data.summary.dueThisMonth)}
          </AppText>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, marginTop: space.xs }}>
            <AppText variant="caption" color={c.heroText} style={{ opacity: 0.85 }}>
              {t('billsPaidThisMonth', { amount: formatEtb(data.summary.paidThisMonth) })}
            </AppText>
            {data.summary.overdueCount > 0 && <Pill tone="error" label={t('billsOverdueN', { n: data.summary.overdueCount })} />}
          </View>
        </View>
      </Tilt3D>

      <AppText variant="caption" muted style={{ marginTop: space.md, marginBottom: space.sm }}>
        {t('billsDetectHint')}
      </AppText>

      {data.bills.length === 0 ? (
        <Card>
          <EmptyState icon="calendar-sync-outline" title={t('billsEmptyTitle')} body={t('billsEmptyBody')} />
        </Card>
      ) : (
        <View style={{ gap: space.sm }}>
          {data.bills.map((b, i) => (
            <Tilt3D key={b.key} delay={80 + i * 60}>
              <Card style={{ gap: space.sm, opacity: b.paidThisPeriod ? 0.75 : 1 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
                  <CategoryIcon category={s.categories.find((x) => x.id === b.categoryId)} size={40} />
                  <View style={{ flex: 1, gap: 2 }}>
                    <AppText variant="label" numberOfLines={1}>
                      {b.name}
                    </AppText>
                    <AppText variant="caption" muted>
                      {b.cadence === 'monthly' ? t('billMonthly', { day: b.day }) : t('billWeekly', { day: weekday(b.day) })}
                    </AppText>
                  </View>
                  <View style={{ alignItems: 'flex-end', gap: 4 }}>
                    <AppText variant="label" style={{ fontVariant: ['tabular-nums'] }}>
                      {formatEtb(b.amount)}
                    </AppText>
                    <Pill tone={billTone(b.status)} label={t(billStatusKey[b.status])} />
                  </View>
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                  <AppText variant="caption" muted>
                    {b.paidThisPeriod ? t('billNext', { date: shortDate(b.nextDue, language) }) : t('billDueOn', { date: shortDate(b.nextDue, language) })}
                  </AppText>
                  <Button label={t('billNotRecurring')} kind="text" compact icon="eye-off-outline" onPress={() => dismiss(b)} />
                </View>
              </Card>
            </Tilt3D>
          ))}
        </View>
      )}

      {data.hidden > 0 && <Button label={t('billsShowHidden', { n: data.hidden })} kind="outline" icon="eye-outline" style={{ marginTop: space.lg }} onPress={() => actions.restoreRecurring()} />}
    </Screen>
  );
}
