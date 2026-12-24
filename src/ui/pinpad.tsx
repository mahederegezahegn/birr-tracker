import { Pressable, View } from 'react-native';

import { space, useColors } from '@/theme';

import { AppText, Icon } from './primitives';

export const PIN_LENGTH = 4;

export function PinDots({ length, error }: { length: number; error?: boolean }) {
  const c = useColors();
  return (
    <View style={{ flexDirection: 'row', gap: 14, justifyContent: 'center' }} accessibilityLabel={`${length} of ${PIN_LENGTH} digits entered`}>
      {Array.from({ length: PIN_LENGTH }, (_, i) => {
        const filled = i < length;
        const color = error ? c.error : c.primary;
        return <View key={i} style={{ width: 14, height: 14, borderRadius: 7, backgroundColor: filled ? color : 'transparent', borderWidth: 2, borderColor: filled ? color : c.outline }} />;
      })}
    </View>
  );
}

/** Numeric keypad. `onBiometric` adds the fingerprint key bottom-left. */
export function PinPad({ onDigit, onDelete, onBiometric, disabled }: { onDigit: (d: string) => void; onDelete: () => void; onBiometric?: () => void; disabled?: boolean }) {
  const c = useColors();
  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'bio', '0', 'del'];
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: space.md, maxWidth: 280, alignSelf: 'center', opacity: disabled ? 0.4 : 1 }}>
      {keys.map((k) => {
        if (k === 'bio' && !onBiometric) return <View key={k} style={{ width: 72, height: 60 }} />;
        const isAction = k === 'bio' || k === 'del';
        return (
          <Pressable
            key={k}
            disabled={disabled}
            onPress={() => (k === 'del' ? onDelete() : k === 'bio' ? onBiometric?.() : onDigit(k))}
            accessibilityRole="button"
            accessibilityLabel={k === 'del' ? 'Delete' : k === 'bio' ? 'Use fingerprint' : k}
            style={({ pressed }) => ({
              width: 72,
              height: 60,
              borderRadius: 30,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: k === 'bio' ? c.secondaryContainer : isAction ? 'transparent' : c.surfaceContainer,
              opacity: pressed ? 0.7 : 1,
            })}>
            {k === 'del' ? (
              <Icon name="backspace-outline" size={22} color={c.textMuted} />
            ) : k === 'bio' ? (
              <Icon name="fingerprint" size={26} color={c.onSecondaryContainer} />
            ) : (
              <AppText variant="headline" style={{ fontWeight: '500' }}>
                {k}
              </AppText>
            )}
          </Pressable>
        );
      })}
    </View>
  );
}
