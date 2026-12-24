import { router } from 'expo-router';
import { Pressable, View } from 'react-native';

import { actions, useApp } from '@/data/store';
import type { Language } from '@/data/types';
import { OnboardingFrame } from '@/features/OnboardingFrame';
import { useT } from '@/i18n';
import { radius, space, useColors } from '@/theme';
import { AppText, Button, Icon } from '@/ui/primitives';

const OPTIONS: { value: Language; title: string; subtitle: string }[] = [
  { value: 'en', title: 'English', subtitle: 'With instant አማርኛ toggle in header' },
  { value: 'am', title: 'አማርኛ (Amharic)', subtitle: 'ሙሉ በሙሉ በአማርኛ · English toggle in header' },
];

export default function LanguageStep() {
  const c = useColors();
  const { t } = useT();
  const language = useApp((s) => s.settings.language);
  return (
    <OnboardingFrame step={2} footer={<Button label={`${t('continue')}  →`} onPress={() => router.push('/onboarding/permission')} />}>
      <View style={{ flex: 1, justifyContent: 'center', gap: space.md }}>
        <Icon name="translate" size={32} color={c.primary} />
        <AppText variant="headline" accessibilityRole="header">
          {t('chooseLanguage')}
        </AppText>
        <AppText muted>{t('canSwitch')}</AppText>
        <View style={{ gap: space.sm, marginTop: space.md }} accessibilityRole="radiogroup">
          {OPTIONS.map((o) => {
            const selected = language === o.value;
            return (
              <Pressable
                key={o.value}
                accessibilityRole="radio"
                accessibilityState={{ checked: selected }}
                onPress={() => actions.updateSettings({ language: o.value })}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: space.md,
                  padding: space.lg,
                  borderRadius: radius.lg,
                  borderWidth: selected ? 2 : 1,
                  borderColor: selected ? c.primary : c.outlineVariant,
                  backgroundColor: c.surfaceBright,
                }}>
                <View style={{ flex: 1 }}>
                  <AppText variant="subtitle">{o.title}</AppText>
                  <AppText variant="caption" muted>
                    {o.subtitle}
                  </AppText>
                </View>
                <Icon name={selected ? 'check-circle' : 'circle-outline'} size={24} color={selected ? c.primary : c.outline} />
              </Pressable>
            );
          })}
        </View>
      </View>
    </OnboardingFrame>
  );
}
