import { DarkTheme, DefaultTheme, router, ThemeProvider, type Href } from 'expo-router';
import { Stack } from 'expo-router/stack';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useMemo, useRef, useState } from 'react';
import { AppState, View } from 'react-native';

import { ensureLoaded, getState, onStateChange, storageResetReason, useApp, useReady } from '@/data/store';
import { reconcile, syncWatchedSenders } from '@/import/reconcile';
import {
  addNotificationTapListener,
  ensureNotificationSetup,
  getNotificationPermission,
  requestNotificationPermission,
  scheduleAllNotifications,
  takeLaunchNotificationUrl,
} from '@/notify/schedule';
import { checkBudgetAlerts } from '@/notify/run';
import { refreshWidgets } from '@/widget/update';
import { useAutoLock, useLock } from '@/features/lock';
import { LockScreen } from '@/features/LockScreen';
import { useT } from '@/i18n';
import { useColors, useThemeMode } from '@/theme';
import { AnimatedSplash } from '@/ui/AnimatedSplash';
import { toast, ToastHost, useStackHeaderColors } from '@/ui/layout';
import { AppText, Button } from '@/ui/primitives';

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const mode = useThemeMode();
  const c = useColors();
  const { t } = useT();
  const onboarded = useApp((s) => s.settings.onboarded);
  const hasPin = useApp((s) => s.demoPin != null);
  const { locked } = useLock();
  const header = useStackHeaderColors();
  const ready = useReady();
  const anyNotification = useApp((s) => s.settings.morningReminder || s.settings.eveningSummary || s.settings.weeklyReport || s.settings.budgetAlerts);
  useAutoLock();

  const [loadError, setLoadError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  // Phone: open the encrypted DB before showing anything (the splash stays up meanwhile).
  useEffect(() => {
    ensureLoaded()
      .then(() => {
        setLoadError(null);
        if (storageResetReason()) setTimeout(() => toast(t('dbWasReset')), 800);
      })
      .catch((e) => {
        console.error('[db] load failed', e);
        setLoadError(String(e?.message ?? e));
      })
      .finally(() => SplashScreen.hideAsync());
    // `t` only formats the one-off message
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt]);

  // Catch SMS the background task missed: on launch and whenever the app comes back.
  useEffect(() => {
    if (!ready || !onboarded) return;
    syncWatchedSenders();
    reconcile().catch((e) => console.warn('[reconcile]', e));
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') reconcile().catch((e) => console.warn('[reconcile]', e));
    });
    return () => sub.remove();
  }, [ready, onboarded]);

  // Keep the home-screen widget in step with the app: redraw shortly after any data change
  // (imports, edits, budget changes, privacy toggle) and whenever the app is opened.
  useEffect(() => {
    if (!ready) return;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const schedule = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => refreshWidgets(), 800);
    };
    schedule();
    const unsubscribe = onStateChange(schedule);
    // JS timers pause in the background: if the user leaves right after a change, redraw now.
    const appState = AppState.addEventListener('change', (s) => {
      if (s === 'active') schedule();
      else if (s === 'background' && timer) {
        clearTimeout(timer);
        timer = null;
        void refreshWidgets();
      }
    });
    return () => {
      unsubscribe();
      appState.remove();
      if (timer) clearTimeout(timer);
    };
  }, [ready]);

  const navTheme = useMemo(() => {
    const base = mode === 'dark' ? DarkTheme : DefaultTheme;
    return { ...base, colors: { ...base.colors, background: c.background, card: c.background, text: c.text, primary: c.primary, border: c.outlineVariant } };
  }, [mode, c]);

  const showLock = onboarded && hasPin && locked;

  // Morning goal, evening summary and weekly report: their text carries the latest numbers, so
  // re-schedule shortly after any data change and whenever the app is opened (cheap when nothing
  // changed). Budget alerts (80% / 100%) are checked at the same moments.
  useEffect(() => {
    if (!ready || !onboarded) return;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const schedule = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        timer = null;
        void checkBudgetAlerts();
        void scheduleAllNotifications(getState());
      }, 1500);
    };
    schedule();
    const unsubscribe = onStateChange(schedule);
    const appState = AppState.addEventListener('change', (s) => {
      if (s === 'active') schedule();
      else if (s === 'background' && timer) {
        clearTimeout(timer);
        timer = null;
        void checkBudgetAlerts();
        void scheduleAllNotifications(getState());
      }
    });
    return () => {
      unsubscribe();
      appState.remove();
      if (timer) clearTimeout(timer);
    };
  }, [ready, onboarded]);

  // Ask for the notification permission once after onboarding (never over the PIN screen). If the
  // user says no, the setting stays on and Settings explains how to allow notifications.
  const askedPermission = useRef(false);
  useEffect(() => {
    if (!ready || !onboarded || !anyNotification || showLock || askedPermission.current) return;
    askedPermission.current = true;
    (async () => {
      try {
        await ensureNotificationSetup(getState().settings.language);
        if ((await getNotificationPermission()) === 'undetermined' && (await requestNotificationPermission())) {
          await scheduleAllNotifications(getState());
          void checkBudgetAlerts();
        }
      } catch (e) {
        console.warn('[notify] setup failed', e);
      }
    })();
  }, [ready, onboarded, anyNotification, showLock]);

  // A tapped notification (app running, or launched by the tap) opens the URL it carries, e.g. the
  // "set today's goal" sheet. The PIN overlay still covers it while the app is locked.
  const [tappedUrl, setTappedUrl] = useState<string | null>(null);
  useEffect(() => {
    takeLaunchNotificationUrl().then((url) => url && setTappedUrl(url));
    return addNotificationTapListener(setTappedUrl);
  }, []);
  useEffect(() => {
    if (!tappedUrl || !ready || !onboarded) return;
    // Give the navigator a moment to mount on a cold start.
    const timer = setTimeout(() => {
      setTappedUrl(null);
      try {
        router.push(tappedUrl as Href);
      } catch (e) {
        console.warn('[notify] open failed', e);
      }
    }, 150);
    return () => clearTimeout(timer);
  }, [tappedUrl, ready, onboarded]);

  // Same element at the same position in both trees below, so it survives the !ready → ready switch.
  // It leaves on a load error too, so the retry screen is reachable.
  const splash = <AnimatedSplash ready={ready || loadError != null} />;

  if (!ready) {
    return (
      <>
      <View style={{ flex: 1, backgroundColor: c.background, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 12 }}>
        {loadError && (
          <>
            <AppText variant="title">{t('dbLoadFailed')}</AppText>
            <AppText variant="mono" muted style={{ textAlign: 'center' }} selectable>
              {loadError}
            </AppText>
            <Button label={t('tryAgain')} icon="refresh" onPress={() => setAttempt((n) => n + 1)} />
          </>
        )}
      </View>
      {splash}
      </>
    );
  }

  return (
    <>
    <ThemeProvider value={navTheme}>
      <StatusBar style={mode === 'dark' ? 'light' : 'dark'} />
      <View style={{ flex: 1 }}>
        <Stack screenOptions={{ ...header, headerTitleStyle: { fontWeight: '700' } }}>
          <Stack.Protected guard={!onboarded}>
            <Stack.Screen name="onboarding" options={{ headerShown: false }} />
          </Stack.Protected>
          <Stack.Protected guard={onboarded}>
            <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
            <Stack.Screen name="transaction/[id]" options={{ title: t('transactionDetail') }} />
            <Stack.Screen name="add-cash" options={{ title: t('addCashExpense'), presentation: 'modal' }} />
            <Stack.Screen name="review" options={{ title: t('needsReview') }} />
            <Stack.Screen name="categories" options={{ title: t('categoriesRules') }} />
            <Stack.Screen name="settings" options={{ title: t('settings') }} />
            <Stack.Screen name="widgets" options={{ title: t('widgetPreview') }} />
            <Stack.Screen name="theme" options={{ title: t('appearance') }} />
            <Stack.Screen name="bills" options={{ title: t('billsTitle') }} />
            <Stack.Screen name="savings" options={{ title: t('savingsTitle') }} />
            <Stack.Screen name="planning" options={{ title: t('planningTitle') }} />
            <Stack.Screen name="sms-test" options={{ title: 'SMS test (developer)' }} />
            <Stack.Screen name="login" options={{ title: "Log in", presentation: "modal" }} />
          </Stack.Protected>
        </Stack>
        {showLock && <LockScreen />}
        <ToastHost />
      </View>
    </ThemeProvider>
    {splash}
    </>
  );
}
