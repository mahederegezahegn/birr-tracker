import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { AppState, Linking, Platform, View } from 'react-native';

import { OnboardingFrame } from '@/features/OnboardingFrame';
import { useT } from '@/i18n';
import { hasSmsPermissions, requestSmsPermissions } from '@/sms/permissions';
import { radius, space, useColors } from '@/theme';
import { AppText, Button, Icon } from '@/ui/primitives';

export default function PermissionStep() {
  const c = useColors();
  const { t } = useT();
  // 'denied' / 'blocked' show the manual steps (Android blocks SMS access for apps
  // installed outside Play Store until "Allow restricted settings" is turned on).
  const [status, setStatus] = useState<'idle' | 'denied' | 'blocked'>('idle');

  // When the user comes back from Android settings, continue if access was granted.
  useEffect(() => {
    if (status === 'idle') return;
    const sub = AppState.addEventListener('change', async (s) => {
      if (s === 'active' && (await hasSmsPermissions())) router.push('/onboarding/senders');
    });
    return () => sub.remove();
  }, [status]);

  const allow = async () => {
    // The browser demo has no SMS inbox, so it continues with the demo senders.
    if (Platform.OS === 'android') {
      const result = await requestSmsPermissions();
      if (result !== 'granted') {
        setStatus(result);
        return;
      }
    }
    router.push('/onboarding/senders');
  };

  const steps = [t('permStep1'), t('permStep2'), t('permStep3'), t('permStep4')];

  return (
    <OnboardingFrame
      step={3}
      footer={
        status === 'idle' ? (
          <Button label={t('allowSms')} icon="message-lock-outline" onPress={allow} />
        ) : (
          <>
            <Button label={t('openAppSettings')} icon="cog-outline" onPress={() => Linking.openSettings()} />
            <Button label={t('tryAgain')} kind="text" onPress={allow} />
          </>
        )
      }>
      <View style={{ flex: 1, justifyContent: 'center', gap: space.md }}>
        <View style={{ width: 64, height: 64, borderRadius: radius.lg, backgroundColor: status === 'idle' ? c.secondaryContainer : c.warningContainer, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name={status === 'idle' ? 'message-text-lock-outline' : 'shield-alert-outline'} size={32} color={status === 'idle' ? c.onSecondaryContainer : c.onWarningContainer} />
        </View>
        <AppText variant="headline" accessibilityRole="header">
          {status === 'idle' ? t('smsPermissionTitle') : t('smsBlockedTitle')}
        </AppText>
        <AppText muted>{status === 'idle' ? t('smsPermissionBody') : t('smsBlockedBody')}</AppText>
        {status !== 'idle' && (
          <View style={{ gap: space.sm, backgroundColor: c.surfaceContainer, borderRadius: radius.md, padding: space.md }}>
            {steps.map((step, i) => (
              <View key={step} style={{ flexDirection: 'row', gap: space.sm }}>
                <View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: c.primary, alignItems: 'center', justifyContent: 'center' }}>
                  <AppText variant="caption" color={c.onPrimary} style={{ fontWeight: '700' }}>
                    {i + 1}
                  </AppText>
                </View>
                <AppText style={{ flex: 1 }}>{step}</AppText>
              </View>
            ))}
          </View>
        )}
      </View>
    </OnboardingFrame>
  );
}
