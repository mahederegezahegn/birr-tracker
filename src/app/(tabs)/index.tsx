import { router } from 'expo-router';
import { useMemo, type ReactNode } from 'react';
import { View } from 'react-native';

import { useApp } from '@/data/store';
import { useToday } from '@/data/useToday';
import { reconcile } from '@/import/reconcile';
import { useT } from '@/i18n';
import { radius, space, useColors } from '@/theme';
import { BankAvatar } from '@/ui/expense';
import { TransactionRow } from '@/ui/finance';
import { Columns, Screen } from '@/ui/layout';
import { AppText, Banner, Button, EmptyState, FadeIn, Icon } from '@/ui/primitives';

const DAY = 24 * 60 * 60 * 1000;

function SectionTitle({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: space.lg, marginBottom: space.sm, gap: space.sm }}>
      <AppText variant="title" style={{ flexShrink: 1 }} numberOfLines={1}>
        {title}
      </AppText>
      {children}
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
  const transactions = useApp((s) => s.transactions);
  const accounts = useApp((s) => s.accounts);
  const categories = useApp((s) => s.categories);
  const reviews = useApp((s) => s.reviews);
  const smsSeenAt = useApp((s) => s.settings.smsSeenAt ?? 0);
  const { t } = useT();

  const todayKey = useToday();
  const todaySms = useMemo(() => {
    const [y, m, d] = todayKey.split('-').map(Number);
    const start = new Date(y, m - 1, d).getTime();
    return transactions.filter((tx) => tx.source === 'sms' && tx.occurredAt >= start && tx.occurredAt < start + DAY);
  }, [transactions, todayKey]);

  const newSms = todaySms.filter((tx) => tx.occurredAt > smsSeenAt).length;
  const openTx = (id: string) => router.push({ pathname: '/transaction/[id]', params: { id } });
  const catOf = (id: string) => categories.find((x) => x.id === id);
  const accOf = (id: string | null) => (id ? accounts.find((a) => a.id === id) : undefined);

  if (transactions.length === 0) {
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
    <View style={{ marginTop: space.sm, gap: space.sm }}>
      {reviews.length > 0 && (
        <Banner tone="warning" icon="message-alert-outline" title={t('needReview', { n: reviews.length })} subtitle={t('needReviewHint')} onPress={() => router.push('/review')} />
      )}
    </View>
  );

  const activity = (
    <FadeIn delay={140} style={{ marginTop: space.sm }}>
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
          {todaySms.map((tx) => (
            <TransactionRow key={tx.id} tx={tx} category={catOf(tx.categoryId)} account={accOf(tx.accountId)} leading={<BankAvatar account={accOf(tx.accountId)} />} onPress={() => openTx(tx.id)} />
          ))}
        </View>
      )}
    </FadeIn>
  );

  return (
    <Screen allowWide>
      <Columns left={overview} right={activity} />
    </Screen>
  );
}
