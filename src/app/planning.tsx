import { useMemo } from 'react';
import { Pressable, View } from 'react-native';

import { daysUntilPayday, detectSalary, nextPayday, paydayDay } from '@/data/income';
import { formatEtb } from '@/data/money';
import { dailyBudget } from '@/data/selectors';
import { actions, useAppState } from '@/data/store';
import type { AppState } from '@/data/types';
import { useToday } from '@/data/useToday';
import { useT } from '@/i18n';
import { radius, space, useColors } from '@/theme';
import { go, shortDate } from '@/ui/insightCards';
import { Screen } from '@/ui/layout';
import { Tilt3D } from '@/ui/motion';
import { AppText, Button, Card, Chip, Icon, Segmented } from '@/ui/primitives';

const DAYS = Array.from({ length: 31 }, (_, i) => i + 1);

function planInfo(s: AppState, now = Date.now()) {
  return { salary: detectSalary(s.transactions, now), day: paydayDay(s, now), next: nextPayday(s, now), days: daysUntilPayday(s, now), daily: dailyBudget(s, now) };
}

/** Payday & planning: detected salary, payday day, and how the daily goal is spread. */
export default function PlanningScreen() {
  const c = useColors();
  const s = useAppState();
  const { t, language } = useT();
  const today = useToday();
  const { payday, goalPeriod } = s.settings;

  // eslint-disable-next-line react-hooks/exhaustive-deps -- today: recompute after midnight
  const info = useMemo(() => planInfo(s), [s, today]);

  const detectedDay = info.salary?.day ?? null;

  return (
    <Screen>
      <Tilt3D>
        <View style={{ backgroundColor: c.heroBg, borderRadius: radius.xl, padding: space.lg, gap: space.sm, marginTop: space.md }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
            <Icon name="cash-clock" size={22} color={c.accentPop} />
            <AppText variant="caption" color={c.heroText} style={{ opacity: 0.85 }}>
              {t('planNextPayday')}
            </AppText>
          </View>
          {info.next != null ? (
            <>
              <AppText variant="display" color={c.heroText}>
                {shortDate(info.next, language)}
              </AppText>
              <AppText variant="label" color={c.accentPop}>
                {info.days === 1 ? t('paydayTomorrow') : t('paydayInDays', { n: info.days ?? 0 })}
              </AppText>
            </>
          ) : (
            <AppText variant="title" color={c.heroText}>
              {t('planPaydayUnknown')}
            </AppText>
          )}
        </View>
      </Tilt3D>

      <Tilt3D delay={80}>
        <Card style={{ marginTop: space.md, gap: space.xs }}>
          <AppText variant="subtitle">{t('planDetected')}</AppText>
          <AppText variant="body" muted>
            {info.salary ? t('planDetectedBody', { amount: formatEtb(info.salary.amount), payer: info.salary.payer, day: info.salary.day }) : t('planNoSalary')}
          </AppText>
        </Card>
      </Tilt3D>

      <Tilt3D delay={140}>
        <Card style={{ marginTop: space.md, gap: space.md }}>
          <View style={{ gap: 2 }}>
            <AppText variant="subtitle">{t('planPayday')}</AppText>
            <AppText variant="caption" muted>
              {t('planPaydayHint')}
            </AppText>
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
            <Chip
              label={detectedDay != null ? t('planPaydayAuto', { day: detectedDay }) : t('planPaydayUnknown')}
              selected={payday == null}
              icon={detectedDay != null ? 'auto-fix' : undefined}
              onPress={() => actions.updateSettings({ payday: null })}
            />
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {DAYS.map((d) => {
              const selected = payday === d;
              const detected = payday == null && detectedDay === d;
              return (
                <Pressable
                  key={d}
                  onPress={() => actions.updateSettings({ payday: d })}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  accessibilityLabel={t('entryPaydayDay', { day: d })}
                  style={({ pressed }) => ({
                    width: 38,
                    height: 38,
                    borderRadius: 19,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: selected ? c.primary : detected ? c.secondaryContainer : c.surfaceContainer,
                    borderWidth: detected ? 1 : 0,
                    borderColor: c.primary,
                    opacity: pressed ? 0.7 : 1,
                  })}>
                  <AppText variant="label" color={selected ? c.onPrimary : c.text} style={{ fontVariant: ['tabular-nums'] }}>
                    {d}
                  </AppText>
                </Pressable>
              );
            })}
          </View>
        </Card>
      </Tilt3D>

      <Tilt3D delay={200}>
        <Card style={{ marginTop: space.md, gap: space.md }}>
          <AppText variant="subtitle">{t('planGoalPeriod')}</AppText>
          <Segmented
            options={[
              { value: 'month', label: t('planPeriodMonth') },
              { value: 'payday', label: t('planPeriodPayday') },
            ]}
            value={goalPeriod}
            onChange={(v) => actions.updateSettings({ goalPeriod: v })}
          />
          <AppText variant="caption" muted>
            {goalPeriod === 'payday' && info.day == null ? t('planNeedsPayday') : t('planPeriodHint')}
          </AppText>
          <View style={{ backgroundColor: c.surfaceContainer, borderRadius: radius.md, padding: space.md, gap: 4 }}>
            <AppText variant="caption" muted>
              {t('planPreview')}
            </AppText>
            {info.daily && info.daily.monthLimit > 0 ? (
              <>
                <AppText variant="headline" style={{ fontVariant: ['tabular-nums'] }}>
                  {formatEtb(info.daily.autoAllowance)}
                </AppText>
                <AppText variant="caption" muted>
                  {t('daysLeftN', { n: info.daily.daysLeft })}
                </AppText>
              </>
            ) : (
              <>
                <AppText variant="body">{t('planNoBudget')}</AppText>
                <Button label={t('setMonthlyBudget')} kind="tonal" compact icon="wallet-plus-outline" style={{ alignSelf: 'flex-start', marginTop: space.xs }} onPress={() => go('/budgets')} />
              </>
            )}
          </View>
        </Card>
      </Tilt3D>
    </Screen>
  );
}
