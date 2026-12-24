import { router } from 'expo-router';
import { useState } from 'react';
import { Switch, View } from 'react-native';

import { actions, useApp } from '@/data/store';
import { OnboardingFrame } from '@/features/OnboardingFrame';
import { useT } from '@/i18n';
import { radius, space, useColors } from '@/theme';
import { PIN_LENGTH, PinDots, PinPad } from '@/ui/pinpad';
import { AppText, Button, Icon } from '@/ui/primitives';

export default function PinStep() {
  const c = useColors();
  const { t } = useT();
  const biometrics = useApp((s) => s.settings.biometrics);
  const [first, setFirst] = useState<string | null>(null);
  const [pin, setPin] = useState('');
  const [error, setError] = useState(false);
  const [done, setDone] = useState(false);

  const onDigit = (d: string) => {
    if (done) return;
    const next = (pin + d).slice(0, PIN_LENGTH);
    setPin(next);
    setError(false);
    if (next.length < PIN_LENGTH) return;
    if (!first) {
      setFirst(next);
      setTimeout(() => setPin(''), 120);
    } else if (next === first) {
      actions.setDemoPin(next);
      setDone(true);
    } else {
      setError(true);
      setFirst(null);
      setTimeout(() => setPin(''), 300);
    }
  };

  return (
    <OnboardingFrame step={4} footer={<Button label={t('savePinScan')} disabled={!done} onPress={() => router.push('/onboarding/import')} />}>
      <View style={{ flex: 1, justifyContent: 'center', gap: space.lg }}>
        <View style={{ alignItems: 'center', gap: 4 }}>
          <AppText variant="headline" accessibilityRole="header">
            {done ? t('saved') : first ? t('confirmPin') : t('createPin')}
          </AppText>
          <AppText muted={!error} color={error ? c.error : undefined} style={{ textAlign: 'center' }} accessibilityLiveRegion="polite">
            {error ? t('pinMismatch') : t('createPinHint')}
          </AppText>
        </View>
        {done ? (
          <View style={{ alignItems: 'center' }}>
            <Icon name="check-circle" size={48} color={c.primary} />
          </View>
        ) : (
          <PinDots length={pin.length} error={error} />
        )}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.md, borderRadius: radius.md, backgroundColor: c.surfaceContainer }}>
          <Icon name="fingerprint" size={22} color={c.primary} />
          <View style={{ flex: 1 }}>
            <AppText variant="label">{t('enableFingerprint')}</AppText>
            <AppText variant="caption" muted>
              {t('enableFingerprintHint')}
            </AppText>
          </View>
          <Switch
            value={biometrics}
            onValueChange={(v) => actions.updateSettings({ biometrics: v })}
            trackColor={{ true: c.primary, false: c.outlineVariant }}
            thumbColor={c.surfaceBright}
            accessibilityLabel={t('enableFingerprint')}
          />
        </View>
        {!done && <PinPad onDigit={onDigit} onDelete={() => setPin((p) => p.slice(0, -1))} />}
      </View>
    </OnboardingFrame>
  );
}
