import { router } from 'expo-router';
import { View } from 'react-native';

import { actions, storageKind } from '@/data/store';
import { OnboardingFrame } from '@/features/OnboardingFrame';
import { useT } from '@/i18n';
import { brand, radius, space, useColors } from '@/theme';
import { LogoMark } from '@/ui/Logo';
import { AppText, Button, Icon, type IconName } from '@/ui/primitives';

function Feature({ icon, title, body }: { icon: IconName; title: string; body: string }) {
  const c = useColors();
  return (
    <View style={{ flexDirection: 'row', gap: space.md, alignItems: 'center', backgroundColor: c.surfaceContainer, borderRadius: radius.md, padding: space.md }}>
      <Icon name={icon} size={22} color={c.primary} />
      <View style={{ flex: 1 }}>
        <AppText variant="label">{title}</AppText>
        <AppText variant="caption" muted>
          {body}
        </AppText>
      </View>
    </View>
  );
}

export default function Welcome() {
  const { t } = useT();
  return (
    <OnboardingFrame
      step={1}
      back={false}
      footer={
        <>
          <Button label={`${t('chooseSenders')}  →`} onPress={() => router.push('/onboarding/language')} />
          {/* The demo only exists in the browser; the phone always starts from real SMS. */}
          {storageKind === 'demo' && <Button label={t('skipDemo')} kind="text" onPress={() => actions.completeOnboarding()} />}
        </>
      }>
      <View style={{ flex: 1, justifyContent: 'center', gap: space.lg }}>
        <LogoMark size={72} color={brand.mint} background={brand.deep} />
        <AppText variant="display" accessibilityRole="header">
          {t('welcomeTitle')}
        </AppText>
        <AppText muted>{t('welcomeBody')}</AppText>
        <View style={{ gap: space.sm }}>
          <Feature icon="wifi-off" title={t('offlineTitle')} body={t('offlineBody')} />
          <Feature icon="shield-lock-outline" title={t('vaultTitle')} body={t('vaultBody')} />
        </View>
      </View>
    </OnboardingFrame>
  );
}
