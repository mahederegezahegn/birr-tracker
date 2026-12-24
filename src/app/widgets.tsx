/**
 * Home-screen widget gallery: every widget style with a live preview (Android: the real widget drawn
 * by the library; web: the same widget JSX drawn with RN views), an "Add to home screen" button per
 * style, a refresh button and the widget privacy switch. Cards spring in one after another, float
 * gently and tilt in 3D toward your finger. The home-screen widgets themselves are still pictures.
 */
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState, type ReactNode } from 'react';
import { Pressable, View, type LayoutChangeEvent } from 'react-native';
import Animated, { FadeInDown, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withRepeat, withSequence, withSpring, withTiming } from 'react-native-reanimated';

import { actions, useAppState } from '@/data/store';
import { useToday } from '@/data/useToday';
import { useT, type StringKey } from '@/i18n';
import { radius, space, useColors } from '@/theme';
import { Screen, toast, useResponsive, MAX_WIDTH } from '@/ui/layout';
import { AppText, Button, Group, Segmented, SwitchRow } from '@/ui/primitives';
import { ADD_CASH_URI, REFRESH_ACTION } from '@/widget/model';
import { WidgetStylePreview } from '@/widget/Preview';
import { WIDGET_NAMES, type WidgetName } from '@/widget/render';
import { buildWidgetSnapshot } from '@/widget/snapshot';
import { LEVEL_SWATCH } from '@/widget/theme';
import { pinWidget, placedWidgetNames, refreshWidgets, widgetsSupported } from '@/widget/update';

type Mode = 'light' | 'dark';

const STYLE_TEXT: Record<WidgetName, { title: StringKey; body: StringKey }> = {
  DailyRing: { title: 'widgetStyleRing', body: 'widgetStyleRingBody' },
  CompactBudget: { title: 'widgetStyleCompact', body: 'widgetStyleCompactBody' },
  CoinStack: { title: 'widgetStyleCoins', body: 'widgetStyleCoinsBody' },
  WeeklyPace: { title: 'widgetStyleWeek', body: 'widgetStyleWeekBody' },
  Overview: { title: 'widgetStyleOverview', body: 'widgetStyleOverviewBody' },
  CategoryBreakdown: { title: 'widgetStyleCategories', body: 'widgetStyleCategoriesBody' },
  SmsFeed: { title: 'widgetStyleFeed', body: 'widgetStyleFeedBody' },
  DailyBudget: { title: 'widgetStyleDaily', body: 'widgetStyleDailyBody' },
};

/** Preview size (dp) per style, close to its default cell size; never wider than the card. */
function previewSize(name: WidgetName, max: number) {
  switch (name) {
    case 'DailyRing':
      return { width: Math.min(176, max), height: 176 };
    case 'CompactBudget':
      return { width: Math.min(320, max), height: 72 };
    case 'CoinStack':
      return { width: Math.min(176, max), height: 186 };
    case 'WeeklyPace':
      return { width: max, height: 220 };
    case 'Overview':
      return { width: max, height: 220 };
    case 'CategoryBreakdown':
      return { width: max, height: 190 };
    case 'SmsFeed':
      return { width: max, height: 230 };
    case 'DailyBudget':
      return { width: max, height: 264 };
  }
}

/** Springs in, floats, and tilts toward the touch point (perspective + rotateX/rotateY). */
function TiltCard({ index, children }: { index: number; children: ReactNode }) {
  const reduce = useReducedMotion();
  const rx = useSharedValue(0);
  const ry = useSharedValue(0);
  const scale = useSharedValue(1);
  const float = useSharedValue(0);
  const [box, setBox] = useState({ w: 1, h: 1 });

  const startFloat = useCallback(() => {
    if (reduce) return;
    float.set(withDelay(index * 260, withRepeat(withSequence(withTiming(-4, { duration: 1700 }), withTiming(0, { duration: 1700 })), -1, false)));
  }, [float, index, reduce]);

  const tilt = useAnimatedStyle(() => ({
    transform: [{ perspective: 800 }, { translateY: float.get() }, { rotateX: `${rx.get()}deg` }, { rotateY: `${ry.get()}deg` }, { scale: scale.get() }],
  }));

  const onLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    setBox({ w: Math.max(1, width), h: Math.max(1, height) });
    startFloat();
  };

  return (
    <Animated.View entering={reduce ? undefined : FadeInDown.delay(140 + index * 90).springify().damping(15)} style={{ marginTop: space.md }}>
      <Animated.View style={tilt} onLayout={onLayout}>
        <Pressable
          onPressIn={(e) => {
            if (reduce) return;
            const { locationX, locationY } = e.nativeEvent;
            ry.set(withSpring((locationX / box.w - 0.5) * 16));
            rx.set(withSpring(-(locationY / box.h - 0.5) * 12));
            scale.set(withSpring(0.98));
          }}
          onPressOut={() => {
            rx.set(withSpring(0));
            ry.set(withSpring(0));
            scale.set(withSpring(1));
          }}>
          {children}
        </Pressable>
      </Animated.View>
    </Animated.View>
  );
}

export default function WidgetsScreen() {
  const c = useColors();
  const s = useAppState();
  const { t } = useT();
  const { width: windowWidth, compact } = useResponsive();
  const [mode, setMode] = useState<Mode>('dark');
  const [refreshing, setRefreshing] = useState(false);
  const [placed, setPlaced] = useState<WidgetName[]>([]);
  const todayKey = useToday();
  // eslint-disable-next-line react-hooks/exhaustive-deps -- todayKey: recompute after midnight
  const snap = useMemo(() => buildWidgetSnapshot(s), [s, todayKey]);

  useFocusEffect(
    useCallback(() => {
      let live = true;
      placedWidgetNames().then((names) => live && setPlaced(names));
      return () => {
        live = false;
      };
    }, []),
  );

  // Screen padding + card padding on each side.
  const content = Math.min(windowWidth, MAX_WIDTH) - (compact ? space.md : space.lg) * 2;
  const maxPreview = Math.max(180, content - space.md * 2);

  const add = async (name: WidgetName) => {
    const ok = await pinWidget(name);
    if (!ok) toast(t('widgetPinUnsupported'));
  };

  const refresh = async () => {
    setRefreshing(true);
    await refreshWidgets();
    setRefreshing(false);
    toast(t('widgetRefreshed'));
  };

  const onWidgetAction = (action: string, data?: Record<string, unknown>) => {
    if (action === 'OPEN_URI' && data?.uri === ADD_CASH_URI) router.push('/add-cash');
    else if (action === REFRESH_ACTION) refresh();
  };

  const legend = [
    { color: LEVEL_SWATCH.ok, label: t('widgetLevelOk') },
    { color: LEVEL_SWATCH.near, label: t('widgetLevelNear') },
    { color: LEVEL_SWATCH.over, label: t('widgetLevelOver') },
  ];

  return (
    <Screen>
      <Animated.View entering={FadeInDown.springify().damping(16)} style={{ marginTop: space.sm, gap: space.sm }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.sm }}>
          <AppText variant="headline" style={{ flex: 1 }}>
            {t('widgetGalleryTitle')}
          </AppText>
          <View style={{ backgroundColor: c.primary, borderRadius: radius.pill, paddingHorizontal: space.md, paddingVertical: 4 }}>
            <AppText variant="caption" color={c.onPrimary} style={{ fontWeight: '700' }}>
              {t('widgetStylesCount', { n: WIDGET_NAMES.length })}
            </AppText>
          </View>
        </View>
        <AppText muted>{t('widgetGallerySubtitle')}</AppText>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.md, marginTop: space.xs }}>
          {legend.map((l) => (
            <View key={l.label} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: l.color, borderWidth: 1, borderColor: '#00000022' }} />
              <AppText variant="caption" muted>
                {l.label}
              </AppText>
            </View>
          ))}
        </View>
      </Animated.View>

      <Animated.View entering={FadeInDown.delay(70).springify().damping(16)} style={{ marginTop: space.lg, gap: space.sm }}>
        <Segmented
          value={mode}
          onChange={setMode}
          options={[
            { value: 'dark', label: t('themeDark') },
            { value: 'light', label: t('themeLight') },
          ]}
        />
        {widgetsSupported && <Button label={t('widgetRefresh')} icon="refresh" kind="tonal" onPress={refresh} loading={refreshing} />}
      </Animated.View>

      {WIDGET_NAMES.map((name, i) => {
        const size = previewSize(name, maxPreview);
        const isPlaced = placed.includes(name);
        return (
          <TiltCard key={name} index={i}>
            <View style={{ backgroundColor: c.surfaceBright, borderRadius: radius.xl, padding: space.md, gap: space.md, borderWidth: 1, borderColor: c.outlineVariant }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
                <View style={{ flex: 1, gap: 2 }}>
                  <AppText variant="title">{t(STYLE_TEXT[name].title)}</AppText>
                  <AppText variant="caption" muted>
                    {t(STYLE_TEXT[name].body)}
                  </AppText>
                </View>
                {isPlaced ? (
                  <View style={{ backgroundColor: c.primary, borderRadius: radius.pill, paddingHorizontal: space.md, paddingVertical: 6 }}>
                    <AppText variant="caption" color={c.onPrimary} style={{ fontWeight: '700' }}>
                      {t('widgetSelected')}
                    </AppText>
                  </View>
                ) : widgetsSupported ? (
                  <Button label={t('widgetUse')} icon="plus" kind="tonal" compact onPress={() => add(name)} />
                ) : null}
              </View>
              {/* Wallpaper backdrop so the widget is seen in context */}
              <View style={{ borderRadius: radius.lg, paddingVertical: space.lg, alignItems: 'center', backgroundColor: mode === 'dark' ? '#0B1F14' : '#5E8C72' }}>
                <WidgetStylePreview key={`${name}-${mode}`} name={name} snap={snap} width={size.width} height={size.height} dark={mode === 'dark'} onAction={onWidgetAction} />
              </View>
            </View>
          </TiltCard>
        );
      })}

      <Animated.View entering={FadeInDown.delay(200 + WIDGET_NAMES.length * 90).springify()} style={{ marginTop: space.lg }}>
        <Group>
          <SwitchRow
            title={t('hideWidgetSpending')}
            subtitle={t('hideWidgetSpendingHint')}
            icon="eye-off-outline"
            value={s.settings.hideWidgetSpending}
            onValueChange={(v) => actions.updateSettings({ hideWidgetSpending: v })}
          />
        </Group>
      </Animated.View>
      <AppText variant="caption" muted style={{ marginTop: space.md, textAlign: 'center' }}>
        {t('widgetTapHint')}
      </AppText>
      <AppText variant="caption" color={c.textMuted} style={{ marginTop: space.xs, textAlign: 'center' }}>
        {widgetsSupported ? t('widgetStillNote') : t('widgetNote')}
      </AppText>
    </Screen>
  );
}
