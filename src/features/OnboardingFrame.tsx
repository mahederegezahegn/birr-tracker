import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { actions, useApp } from '@/data/store';
import { radius, space, useColors } from '@/theme';
import { MAX_WIDTH } from '@/ui/layout';
import { AppText, IconButton } from '@/ui/primitives';

const STEPS = 5;

/** Shared chrome for onboarding steps: back button, progress, language chip, sticky footer. */
export function OnboardingFrame({ step, children, footer, back = true }: { step: number; children: ReactNode; footer: ReactNode; back?: boolean }) {
  const c = useColors();
  const language = useApp((s) => s.settings.language);
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.background }}>
      <View style={{ flex: 1, width: '100%', maxWidth: MAX_WIDTH, alignSelf: 'center', paddingHorizontal: space.xl }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', height: 48, gap: space.sm }}>
          {back && router.canGoBack() ? <IconButton icon="arrow-left" label="Back" onPress={() => router.back()} /> : <View style={{ width: 40 }} />}
          <View style={{ flex: 1, flexDirection: 'row', justifyContent: 'center', gap: 6 }} accessibilityLabel={`Step ${step} of ${STEPS}`}>
            {Array.from({ length: STEPS }, (_, i) => (
              <View key={i} style={{ width: i + 1 === step ? 22 : 8, height: 6, borderRadius: radius.pill, backgroundColor: i + 1 <= step ? c.primary : c.outlineVariant }} />
            ))}
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Switch language"
            style={{ backgroundColor: c.secondaryContainer, borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 4 }}
            onPress={() => actions.updateSettings({ language: language === 'en' ? 'am' : 'en' })}>
            <AppText variant="caption" color={c.onSecondaryContainer} style={{ fontWeight: '700' }}>
              {language === 'en' ? 'EN / አማ' : 'አማ / EN'}
            </AppText>
          </Pressable>
        </View>
        <View style={{ flex: 1 }}>{children}</View>
        <View style={{ paddingVertical: space.lg, gap: space.sm }}>{footer}</View>
      </View>
    </SafeAreaView>
  );
}
