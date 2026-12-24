import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { actions, useApp } from '@/data/store';
import { unlock } from '@/features/lock';
import { OnboardingFrame } from '@/features/OnboardingFrame';
import { reconcile } from '@/import/reconcile';
import { useT } from '@/i18n';
import { radius, space, useColors } from '@/theme';
import { AppText, Banner, Button, Icon, ProgressBar } from '@/ui/primitives';
import { isSmsAvailable } from '@modules/sms';

/** First import. Phone: real full inbox scan. Browser: animates over the demo data. */
export default function ImportStep() {
  const c = useColors();
  const { t } = useT();
  const senders = useApp((s) => s.senders);
  const found = useApp((s) => s.transactions.length);
  const reviews = useApp((s) => s.reviews.length);
  // Phone: the scan is one step, so show partial progress until it returns.
  const [progress, setProgress] = useState(isSmsAvailable ? 0.3 : 0);
  const [error, setError] = useState<string | null>(null);
  const complete = progress >= 1;

  useEffect(() => {
    if (isSmsAvailable) {
      reconcile({ full: true })
        .then(() => setProgress(1))
        .catch((e) => {
          setError(String(e?.message ?? e));
          setProgress(1);
        });
      return;
    }
    const id = setInterval(() => setProgress((p) => Math.min(1, p + 0.08)), 120);
    return () => clearInterval(id);
  }, []);

  const finish = (to: '/review' | null) => {
    unlock(); // the PIN was just created, so skip asking for it right away
    actions.completeOnboarding();
    if (to) setTimeout(() => router.push(to), 0);
  };

  const shown = isSmsAvailable ? (complete ? found : 0) : Math.round(found * progress);

  return (
    <OnboardingFrame
      step={5}
      back={false}
      footer={
        complete ? (
          <>
            {reviews > 0 && <Button label={t('reviewN', { n: reviews })} onPress={() => finish('/review')} />}
            <Button label={t('goHome')} kind={reviews > 0 ? 'text' : 'filled'} onPress={() => finish(null)} />
          </>
        ) : (
          <Button label={t('scanning')} loading disabled />
        )
      }>
      <View style={{ flex: 1, justifyContent: 'center', gap: space.lg }}>
        <View style={{ alignItems: 'center', gap: space.sm }}>
          <View style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: c.secondaryContainer, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name={complete ? 'check' : 'magnify-scan'} size={28} color={c.onSecondaryContainer} />
          </View>
          <AppText variant="caption" muted>
            {complete ? t('scanComplete') : t('scanning')}
          </AppText>
          <AppText variant="headline" accessibilityLiveRegion="polite">
            {t('foundN', { n: shown })}
          </AppText>
          <AppText variant="caption" muted style={{ textAlign: 'center' }}>
            {t('allLocal')}
          </AppText>
          {error && <AppText color={c.error}>{error}</AppText>}
        </View>
        <ProgressBar ratio={progress} />
        <View style={{ backgroundColor: c.surfaceBright, borderRadius: radius.md, borderWidth: 1, borderColor: c.outlineVariant, padding: space.md, gap: 6 }}>
          {senders
            .filter((x) => x.enabled)
            .map((x) => (
              <View key={x.key} style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <AppText variant="label">{x.address}</AppText>
                <AppText variant="mono" muted>
                  {Math.round(x.count * (isSmsAvailable ? (complete ? 1 : 0) : progress))} SMS
                </AppText>
              </View>
            ))}
        </View>
        {complete && reviews > 0 && (
          <Banner tone="warning" icon="message-alert-outline" title={t('needReview', { n: reviews })} subtitle={t('unusualFormat')} onPress={() => finish('/review')} />
        )}
      </View>
    </OnboardingFrame>
  );
}
