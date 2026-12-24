import { router } from 'expo-router';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, useWindowDimensions, View, type ScrollViewProps } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { actions, useApp } from '@/data/store';
import { useLock } from '@/features/lock';
import { useT } from '@/i18n';
import { brand, radius, space, useColors, useThemeMode } from '@/theme';

import { LogoMark } from './Logo';
import { AppText, Icon, IconButton } from './primitives';

/** Content width cap for phone-style single-column screens. */
export const MAX_WIDTH = 480;
/** Content width cap for two-column layouts on tablets, landscape phones and the web. */
export const MAX_WIDE = 1040;
/** At or above this window width, screens that support it switch to two columns. */
export const WIDE_BREAKPOINT = 720;

/** Window-size info for responsive layouts. `wide` = two columns fit comfortably. */
export function useResponsive() {
  const { width, fontScale } = useWindowDimensions();
  const wide = width >= WIDE_BREAKPOINT;
  return { width, wide, compact: width < 360, fontScale, maxWidth: wide ? MAX_WIDE : MAX_WIDTH };
}

/**
 * Two columns side by side on wide screens, stacked on phones.
 * `left`/`right` keep their order when stacked, so put the most important content in `left`.
 */
export function Columns({ left, right, gap = space.lg }: { left: ReactNode; right: ReactNode; gap?: number }) {
  const { wide } = useResponsive();
  if (!wide) {
    return (
      <>
        {left}
        {right}
      </>
    );
  }
  return (
    <View style={{ flexDirection: 'row', gap, alignItems: 'flex-start' }}>
      <View style={{ flex: 1, minWidth: 0 }}>{left}</View>
      <View style={{ flex: 1, minWidth: 0 }}>{right}</View>
    </View>
  );
}

export function Screen({
  children,
  scroll = true,
  padded = true,
  footer,
  allowWide = false,
  ...scrollProps
}: { children: ReactNode; scroll?: boolean; padded?: boolean; footer?: ReactNode; allowWide?: boolean } & ScrollViewProps) {
  const c = useColors();
  const { maxWidth, compact } = useResponsive();
  const inner = {
    width: '100%' as const,
    maxWidth: allowWide ? maxWidth : MAX_WIDTH,
    alignSelf: 'center' as const,
    paddingHorizontal: padded ? (compact ? space.md : space.lg) : 0,
  };
  return (
    <SafeAreaView edges={['bottom']} style={{ flex: 1, backgroundColor: c.background }}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        {scroll ? (
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[inner, { paddingBottom: space.xxl }]} {...scrollProps}>
            {children}
          </ScrollView>
        ) : (
          <View style={[inner, { flex: 1 }]}>{children}</View>
        )}
        {footer && <View style={[inner, { paddingVertical: space.md, backgroundColor: c.background }]}>{footer}</View>}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

/** Top app bar used on the 4 tabs: logo, title, language toggle, theme toggle, settings. */
export function AppBar() {
  const c = useColors();
  const mode = useThemeMode();
  const { t, language } = useT();
  const { maxWidth, compact } = useResponsive();
  return (
    <SafeAreaView edges={['top']} style={{ backgroundColor: c.background }}>
      <View
        style={{
          width: '100%',
          maxWidth,
          alignSelf: 'center',
          flexDirection: 'row',
          alignItems: 'center',
          paddingHorizontal: compact ? space.md : space.lg,
          paddingVertical: space.sm,
          gap: compact ? space.xs : space.sm,
        }}>
        <LogoMark size={36} color={brand.mint} background={brand.deep} />
        <View style={{ flex: 1 }}>
          <AppText variant="label" numberOfLines={1}>
            {t('appName')}
          </AppText>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
            <Icon name="lock-outline" size={11} color={c.textMuted} />
            <AppText variant="caption" muted style={{ fontSize: 11 }}>
              {t('offlineEncrypted')}
            </AppText>
          </View>
        </View>
        <Pressable
          onPress={() => actions.updateSettings({ language: language === 'en' ? 'am' : 'en' })}
          accessibilityRole="button"
          accessibilityLabel="Switch language"
          style={{ backgroundColor: c.secondaryContainer, borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 5 }}>
          <AppText variant="caption" color={c.onSecondaryContainer} style={{ fontWeight: '700' }}>
            {language === 'en' ? 'EN / አማ' : 'አማ / EN'}
          </AppText>
        </Pressable>
        <IconButton
          icon={mode === 'dark' ? 'weather-sunny' : 'weather-night'}
          label="Toggle dark mode"
          onPress={() => actions.updateSettings({ theme: mode === 'dark' ? 'light' : 'dark' })}
        />
        <IconButton icon="cog-outline" label={t('settings')} onPress={() => router.push('/settings')} />
      </View>
    </SafeAreaView>
  );
}

export function Sheet({ visible, onClose, title, children }: { visible: boolean; onClose: () => void; title: string; children: ReactNode }) {
  const c = useColors();
  // A Modal draws above everything, including the PIN lock overlay, so hide sheets while the
  // app is locked (same condition as the overlay in the root layout); they reappear on unlock.
  const { locked } = useLock();
  const lockShown = useApp((s) => locked && s.settings.onboarded && s.demoPin != null);
  return (
    <Modal visible={visible && !lockShown} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={{ flex: 1, backgroundColor: c.scrim }} onPress={onClose} accessibilityLabel="Close" />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <SafeAreaView edges={['bottom']} style={{ backgroundColor: c.surfaceBright, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl }}>
          <View style={{ width: '100%', maxWidth: MAX_WIDTH, alignSelf: 'center', padding: space.lg, gap: space.md }}>
            <View style={{ alignSelf: 'center', width: 36, height: 4, borderRadius: 2, backgroundColor: c.outlineVariant }} />
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <AppText variant="title">{title}</AppText>
              <IconButton icon="close" label="Close" onPress={onClose} />
            </View>
            {children}
          </View>
        </SafeAreaView>
      </KeyboardAvoidingView>
    </Modal>
  );
}

let showToastImpl: ((msg: string) => void) | null = null;
export const toast = (msg: string) => showToastImpl?.(msg);

/** Small snackbar host, mounted once in the root layout. */
export function ToastHost() {
  const c = useColors();
  const [message, setMessage] = useState<string | null>(null);
  const [opacity] = useState(() => new Animated.Value(0));
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    showToastImpl = (msg) => {
      setMessage(msg);
      Animated.timing(opacity, { toValue: 1, duration: 150, useNativeDriver: Platform.OS !== 'web' }).start();
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => {
        Animated.timing(opacity, { toValue: 0, duration: 200, useNativeDriver: Platform.OS !== 'web' }).start(() => setMessage(null));
      }, 2400);
    };
    return () => {
      showToastImpl = null;
    };
  }, [opacity]);

  if (!message) return null;
  return (
    <Animated.View
      pointerEvents="none"
      accessibilityLiveRegion="polite"
      style={{ position: 'absolute', left: 0, right: 0, bottom: 96, alignItems: 'center', opacity }}>
      <View style={{ maxWidth: MAX_WIDTH - 32, backgroundColor: c.text, borderRadius: radius.md, paddingHorizontal: space.lg, paddingVertical: space.md }}>
        <AppText variant="label" color={c.background}>
          {message}
        </AppText>
      </View>
    </Animated.View>
  );
}

/** Header for pushed screens (detail, settings…). */
export function useStackHeaderColors() {
  const c = useColors();
  return {
    headerStyle: { backgroundColor: c.background },
    headerTintColor: c.text,
    headerShadowVisible: false,
    contentStyle: { backgroundColor: c.background },
  };
}
