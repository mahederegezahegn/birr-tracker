import { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useApp } from '@/data/store';
import { useT } from '@/i18n';
import { space, useColors } from '@/theme';
import { toast } from '@/ui/layout';
import { PIN_LENGTH, PinDots, PinPad } from '@/ui/pinpad';
import { AppText, Icon, Pill } from '@/ui/primitives';

import { authenticateBiometric, canUseBiometrics } from './biometrics';
import { tryPin, unlock, useLock } from './lock';

/** Full-screen overlay; the app underneath keeps its navigation state. */
export function LockScreen() {
  const c = useColors();
  const { t } = useT();
  const biometricsOn = useApp((s) => s.settings.biometrics);
  const { cooldownUntil } = useLock();
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [bioAvailable, setBioAvailable] = useState(false);

  const secondsLeft = Math.max(0, Math.ceil((cooldownUntil - now) / 1000));
  const coolingDown = secondsLeft > 0;

  useEffect(() => {
    if (!coolingDown) return;
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, [coolingDown]);

  const tryBiometric = useCallback(async () => {
    if (await authenticateBiometric(t('unlockTitle'))) unlock();
  }, [t]);

  useEffect(() => {
    if (!biometricsOn) return;
    canUseBiometrics().then((ok) => {
      setBioAvailable(ok);
      if (ok) tryBiometric();
    });
  }, [biometricsOn, tryBiometric]);

  const onDigit = (d: string) => {
    if (coolingDown) return;
    const next = (pin + d).slice(0, PIN_LENGTH);
    setPin(next);
    setError(null);
    if (next.length === PIN_LENGTH) {
      const res = tryPin(next);
      setNow(Date.now());
      if (res.result === 'wrong') setError(t('wrongPin', { n: res.left }));
      if (res.result === 'cooldown') setError(null);
      setTimeout(() => setPin(''), 150);
    }
  };

  return (
    <View style={{ position: 'absolute', inset: 0, backgroundColor: c.background }} accessibilityViewIsModal>
      <SafeAreaView style={{ flex: 1, padding: space.xl, justifyContent: 'space-between' }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          {coolingDown ? (
            <Pill tone="error" label={t('lockedCooldown', { s: secondsLeft })} />
          ) : (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <Icon name="lock-outline" size={14} color={c.textMuted} />
              <AppText variant="caption" muted>
                AES-256 · Local vault
              </AppText>
            </View>
          )}
        </View>

        <View style={{ alignItems: 'center', gap: space.md }}>
          <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: coolingDown ? c.errorContainer : c.primary, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name={coolingDown ? 'shield-alert-outline' : 'fingerprint'} size={32} color={coolingDown ? c.onErrorContainer : c.onPrimary} />
          </View>
          <AppText variant="headline" style={{ textAlign: 'center' }}>
            {coolingDown ? t('tooManyPins') : t('unlockTitle')}
          </AppText>
          <AppText muted={!coolingDown && !error} color={coolingDown || error ? c.error : undefined} style={{ textAlign: 'center' }} accessibilityLiveRegion="polite">
            {coolingDown ? t('tryAgainIn', { s: secondsLeft }) : (error ?? t('unlockHint'))}
          </AppText>
          <View style={{ marginVertical: space.md }}>
            <PinDots length={coolingDown ? PIN_LENGTH : pin.length} error={coolingDown || !!error} />
          </View>
          <PinPad disabled={coolingDown} onDigit={onDigit} onDelete={() => setPin((p) => p.slice(0, -1))} onBiometric={biometricsOn ? () => (bioAvailable ? tryBiometric() : toast(t('webOnlyNote'))) : undefined} />
        </View>

        <AppText variant="caption" muted style={{ textAlign: 'center' }}>
          {bioAvailable ? t('unlockFingerprint') : t('demoPinHint')}
        </AppText>
      </SafeAreaView>
    </View>
  );
}
