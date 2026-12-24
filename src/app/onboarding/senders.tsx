import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, Switch, View } from 'react-native';

import { actions, useApp } from '@/data/store';
import { OnboardingFrame } from '@/features/OnboardingFrame';
import { discoverSenders, syncWatchedSenders } from '@/import/reconcile';
import { useT } from '@/i18n';
import { radius, space, useColors } from '@/theme';
import { AppText, Button, EmptyState } from '@/ui/primitives';
import { isSmsAvailable } from '@modules/sms';

export default function SendersStep() {
  const c = useColors();
  const { t } = useT();
  const senders = useApp((s) => s.senders);
  // Phone: list the real bank senders found in the inbox. Browser: keep the demo list.
  const [loading, setLoading] = useState(isSmsAvailable);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isSmsAvailable) return;
    discoverSenders()
      .then((found) => {
        actions.setSenders(found);
        syncWatchedSenders();
      })
      .catch((e) => setError(String(e?.message ?? e)))
      .finally(() => setLoading(false));
  }, []);

  const total = senders.filter((x) => x.enabled).reduce((a, x) => a + x.count, 0);

  return (
    <OnboardingFrame
      step={3}
      footer={
        <Button
          label={t('importN', { n: total })}
          disabled={total === 0 || loading}
          onPress={() => {
            syncWatchedSenders();
            router.push('/onboarding/pin');
          }}
        />
      }>
      <AppText variant="headline" accessibilityRole="header" style={{ marginTop: space.md }}>
        {t('pickSenders')}
      </AppText>
      <AppText variant="caption" muted style={{ marginTop: 4, marginBottom: space.md }}>
        {t('pickSendersHint')}
      </AppText>
      {loading && <ActivityIndicator style={{ marginTop: space.xl }} color={c.primary} />}
      {error && <AppText color={c.error}>{error}</AppText>}
      {!loading && senders.length === 0 && <EmptyState icon="message-off-outline" title={t('noSendersFound')} body={t('noSendersFoundBody')} />}
      <ScrollView contentContainerStyle={{ gap: space.sm }}>
        {senders.map((x) => (
          <View
            key={x.key}
            style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.md, borderRadius: radius.md, backgroundColor: c.surfaceBright, borderWidth: 1, borderColor: c.outlineVariant }}>
            <View style={{ flex: 1 }}>
              <AppText variant="label">{x.name}</AppText>
              <AppText variant="mono" muted>
                {x.address} · {t('smsFound', { n: x.count })}
              </AppText>
              <AppText variant="caption" muted numberOfLines={1} style={{ marginTop: 2 }}>
                {x.lastBody}
              </AppText>
            </View>
            <Switch
              value={x.enabled}
              onValueChange={(v) => {
                actions.toggleSender(x.key, v);
                syncWatchedSenders();
              }}
              trackColor={{ true: c.primary, false: c.outlineVariant }}
              thumbColor={c.surfaceBright}
              accessibilityLabel={x.name}
            />
          </View>
        ))}
      </ScrollView>
    </OnboardingFrame>
  );
}
