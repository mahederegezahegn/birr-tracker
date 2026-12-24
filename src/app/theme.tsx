/**
 * Appearance: surface mode (System / Light / Dark / AMOLED) and accent colour, applied live.
 * A preview card at the top morphs to the new colours with a small 3D tilt; each mode tile shows a
 * miniature of the app in that mode with the current accent.
 */
import { Stack } from 'expo-router/stack';
import { useEffect } from 'react';
import { Pressable, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
  ZoomIn,
} from 'react-native-reanimated';

import { actions, useApp } from '@/data/store';
import type { AccentKey, ThemePreference } from '@/data/types';
import { useT, type StringKey } from '@/i18n';
import { ACCENT_KEYS, accents, radius, space, themes, useColors, usePaletteMode, type Colors } from '@/theme';
import { Screen, useResponsive } from '@/ui/layout';
import { AppText, Icon } from '@/ui/primitives';

const MODES: { value: ThemePreference; label: StringKey; icon: 'theme-light-dark' | 'white-balance-sunny' | 'weather-night' | 'circle' }[] = [
  { value: 'system', label: 'themeSystem', icon: 'theme-light-dark' },
  { value: 'light', label: 'themeLight', icon: 'white-balance-sunny' },
  { value: 'dark', label: 'themeDark', icon: 'weather-night' },
  { value: 'amoled', label: 'themeAmoled', icon: 'circle' },
];

const MORPH = { duration: 420 };

/** Big preview: hero card, progress bar and one transaction row. Colours tween on change. */
function LivePreview({ c, chip }: { c: Colors; chip: string }) {
  const { t } = useT();
  const reduce = useReducedMotion();
  const hero = useSharedValue(c.heroBg);
  const pop = useSharedValue(c.accentPop);
  const surface = useSharedValue(c.surfaceBright);
  const tilt = useSharedValue(0);
  const scale = useSharedValue(1);

  useEffect(() => {
    if (reduce) {
      hero.set(c.heroBg);
      pop.set(c.accentPop);
      surface.set(c.surfaceBright);
      return;
    }
    hero.set(withTiming(c.heroBg, MORPH));
    pop.set(withTiming(c.accentPop, MORPH));
    surface.set(withTiming(c.surfaceBright, MORPH));
    tilt.set(withSequence(withTiming(10, { duration: 160 }), withSpring(0, { damping: 6, stiffness: 140 })));
    scale.set(withSequence(withTiming(0.96, { duration: 140 }), withSpring(1, { damping: 8, stiffness: 180 })));
  }, [c, reduce, hero, pop, surface, tilt, scale]);

  const cardStyle = useAnimatedStyle(() => ({
    backgroundColor: surface.get(),
    transform: [{ perspective: 800 }, { rotateY: `${tilt.get()}deg` }, { rotateX: `${tilt.get() / 2}deg` }, { scale: scale.get() }],
  }));
  const heroStyle = useAnimatedStyle(() => ({ backgroundColor: hero.get() }));
  const popBg = useAnimatedStyle(() => ({ backgroundColor: pop.get() }));

  return (
    <Animated.View style={[{ borderRadius: radius.xl, padding: space.md, gap: space.md, borderWidth: 1, borderColor: c.outlineVariant }, cardStyle]}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <AppText variant="label">{t('livePreview')}</AppText>
        <View style={{ backgroundColor: c.secondaryContainer, borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 4 }}>
          <AppText variant="caption" color={c.onSecondaryContainer} style={{ fontWeight: '700' }}>
            {chip}
          </AppText>
        </View>
      </View>
      <Animated.View style={[{ borderRadius: radius.lg, padding: space.lg, gap: space.sm }, heroStyle]}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <AppText variant="caption" color={c.heroText} style={{ opacity: 0.9 }}>
            {t('previewLeftToday')}
          </AppText>
          <Animated.View style={[{ borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 3 }, popBg]}>
            <AppText variant="caption" color={c.onAccentPop} style={{ fontWeight: '800', fontSize: 11 }}>
              {t('previewOnTrack')}
            </AppText>
          </Animated.View>
        </View>
        <AppText variant="display" color={c.heroText}>
          1,450 <AppText variant="title" color={c.heroText}>ETB</AppText>
        </AppText>
        <View style={{ height: 8, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.18)', overflow: 'hidden' }}>
          <Animated.View style={[{ width: '62%', height: '100%', borderRadius: 4 }, popBg]} />
        </View>
      </Animated.View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
        <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: c.secondaryContainer, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="coffee-outline" size={18} color={c.onSecondaryContainer} />
        </View>
        <View style={{ flex: 1 }}>
          <AppText variant="label">{t('previewCoffee')}</AppText>
          <AppText variant="caption" muted>
            telebirr · 08:15
          </AppText>
        </View>
        <AppText variant="label" color={c.debit}>
          −85 ETB
        </AppText>
      </View>
    </Animated.View>
  );
}

/** Miniature of the app (hero, bars, nav pill) drawn with plain views. */
function MiniApp({ c }: { c: Colors }) {
  return (
    <View style={{ flex: 1, backgroundColor: c.background, padding: 6, gap: 5 }}>
      <View style={{ backgroundColor: c.heroBg, borderRadius: 6, padding: 6, gap: 4 }}>
        <View style={{ width: '45%', height: 4, borderRadius: 2, backgroundColor: c.heroText, opacity: 0.7 }} />
        <View style={{ height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.2)' }}>
          <View style={{ width: '60%', height: 4, borderRadius: 2, backgroundColor: c.accentPop }} />
        </View>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 3, height: 18 }}>
        {[0.5, 0.9, 0.35, 0.7].map((h, i) => (
          <View key={i} style={{ flex: 1, height: `${h * 100}%`, borderRadius: 2, backgroundColor: c.chart[i] }} />
        ))}
      </View>
      <View style={{ marginTop: 'auto', height: 10, borderRadius: 5, backgroundColor: c.navBg, alignItems: 'center', justifyContent: 'center' }}>
        <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: c.accentPop }} />
      </View>
    </View>
  );
}

function ModeTile({ mode, label, icon, selected, accent, onPress, width }: { mode: ThemePreference; label: string; icon: (typeof MODES)[number]['icon']; selected: boolean; accent: AccentKey; onPress: () => void; width: number }) {
  const c = useColors();
  const reduce = useReducedMotion();
  const scale = useSharedValue(1);
  useEffect(() => {
    if (selected && !reduce) scale.set(withSequence(withTiming(0.92, { duration: 90 }), withSpring(1, { damping: 7, stiffness: 240 })));
  }, [selected, reduce, scale]);
  const style = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));
  const preview =
    mode === 'system' ? (
      <View style={{ flex: 1, flexDirection: 'row' }}>
        <MiniApp c={themes.light[accent]} />
        <MiniApp c={themes.dark[accent]} />
      </View>
    ) : (
      <MiniApp c={themes[mode][accent]} />
    );
  return (
    <Animated.View style={[{ width }, style]}>
      <Pressable
        onPress={onPress}
        accessibilityRole="radio"
        accessibilityState={{ selected, checked: selected }}
        accessibilityLabel={label}
        style={{ gap: 6, padding: 6, borderRadius: radius.lg, borderWidth: 2, borderColor: selected ? c.primary : c.outlineVariant, backgroundColor: c.surfaceBright }}>
        <View style={{ height: 84, borderRadius: radius.md, overflow: 'hidden' }}>{preview}</View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 24 }}>
          <Icon name={icon} size={14} color={selected ? c.primary : c.textMuted} />
          <AppText variant="caption" style={{ flex: 1, fontWeight: selected ? '800' : '600' }} numberOfLines={1}>
            {label}
          </AppText>
          {selected && (
            <Animated.View entering={ZoomIn.springify()}>
              <Icon name="check-circle" size={16} color={c.primary} />
            </Animated.View>
          )}
        </View>
      </Pressable>
    </Animated.View>
  );
}

function AccentPill({ k, selected, onPress, width, darkish }: { k: AccentKey; selected: boolean; onPress: () => void; width: number; darkish: boolean }) {
  const c = useColors();
  const a = accents[k];
  const dot = darkish ? a.dark.primary : a.light.primary;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ selected, checked: selected }}
      accessibilityLabel={a.name}
      style={{
        width,
        minHeight: 52,
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.sm,
        paddingHorizontal: space.md,
        borderRadius: radius.pill,
        borderWidth: 2,
        borderColor: selected ? c.primary : c.outlineVariant,
        backgroundColor: selected ? c.secondaryContainer : c.surfaceBright,
      }}>
      <View style={{ width: 30, height: 30, alignItems: 'center', justifyContent: 'center' }}>
        {selected && (
          <Animated.View
            entering={ZoomIn.springify().damping(8)}
            style={{ position: 'absolute', width: 30, height: 30, borderRadius: 15, borderWidth: 2, borderColor: a.pop }}
          />
        )}
        <View style={{ width: 20, height: 20, borderRadius: 10, backgroundColor: dot, borderWidth: 3, borderColor: a.pop }} />
      </View>
      <AppText variant="label" color={selected ? c.onSecondaryContainer : c.text} style={{ flex: 1 }} numberOfLines={1}>
        {a.name}
      </AppText>
      {selected && <Icon name="check" size={18} color={c.onSecondaryContainer} />}
    </Pressable>
  );
}

export default function ThemeScreen() {
  const c = useColors();
  const { t } = useT();
  const paletteMode = usePaletteMode();
  const pref = useApp((s) => s.settings.theme);
  const accent = useApp((s) => s.settings.accent) ?? 'forest';
  const { width, compact } = useResponsive();
  const inner = Math.min(width, 480) - (compact ? space.md : space.lg) * 2;
  const tileW = Math.floor((inner - space.sm * 3) / 4) >= 76 ? Math.floor((inner - space.sm * 3) / 4) : Math.floor((inner - space.sm) / 2);
  const pillW = Math.floor((inner - space.sm) / 2);
  const modeLabel = t(MODES.find((m) => m.value === pref)?.label ?? 'themeSystem');

  return (
    <Screen>
      <Stack.Screen options={{ title: t('appearance') }} />
      <View style={{ gap: space.xl, paddingTop: space.md }}>
        <LivePreview c={c} chip={`${modeLabel} · ${accents[accent].name}`} />

        <View style={{ gap: space.sm }}>
          <AppText variant="subtitle">{t('surfaceMode')}</AppText>
          <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
            {MODES.map((m) => (
              <ModeTile
                key={m.value}
                mode={m.value}
                label={t(m.label)}
                icon={m.icon}
                selected={pref === m.value}
                accent={accent}
                width={tileW}
                onPress={() => actions.updateSettings({ theme: m.value })}
              />
            ))}
          </View>
        </View>

        <View style={{ gap: space.sm }}>
          <AppText variant="subtitle">{t('accentColour')}</AppText>
          <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
            {ACCENT_KEYS.map((k) => (
              <AccentPill key={k} k={k} selected={accent === k} width={pillW} darkish={paletteMode !== 'light'} onPress={() => actions.updateSettings({ accent: k })} />
            ))}
          </View>
        </View>
      </View>
    </Screen>
  );
}
