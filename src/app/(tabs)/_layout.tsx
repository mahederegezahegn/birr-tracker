/**
 * Tabs with a floating pill navigation bar: a sliding lime indicator behind the active tab, icon
 * bounce on select, a raised centre "+" (cash expense) and a badge on Activity counting SMS
 * imported since the user last looked at Activity.
 */
import { router } from 'expo-router';
import { Tabs, type BottomTabBarProps } from 'expo-router/tabs';
import { useEffect, useState } from 'react';
import { Platform, Pressable, View, type LayoutChangeEvent } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
  ZoomIn,
  ZoomOut,
} from 'react-native-reanimated';

import { badgeLabel, smsBadgeCount } from '@/data/badge';
import { actions, useApp } from '@/data/store';
import { useT, type StringKey } from '@/i18n';
import { useColors, useIsAmoled, type Colors } from '@/theme';
import { AppBar, useResponsive } from '@/ui/layout';
import { AppText, Icon, type IconName } from '@/ui/primitives';

const TABS: Record<string, { label: StringKey; icon: IconName; iconActive: IconName }> = {
  index: { label: 'tabHome', icon: 'home-outline', iconActive: 'home' },
  activity: { label: 'tabActivity', icon: 'receipt-text-outline', iconActive: 'receipt-text' },
  budgets: { label: 'tabBudgets', icon: 'wallet-outline', iconActive: 'wallet' },
  reports: { label: 'tabReports', icon: 'chart-box-outline', iconActive: 'chart-box' },
};

const BAR_HEIGHT = 68;
const IND_INSET = 6;
const FAB_SIZE = 60;
/** Fixed badge red: white text keeps AA contrast in every theme. */
const BADGE_RED = '#D32F2F';
const SPRING = { damping: 18, stiffness: 220, mass: 0.8 };

type Box = { x: number; width: number };

function useSmsBadge(activityFocused: boolean) {
  const count = useApp((s) => smsBadgeCount(s, s.settings.smsSeenAt ?? 0));
  // Opening Activity marks SMS as seen; leaving it does too, so items that arrived while the user
  // was looking at the list don't show up as new afterwards.
  useEffect(() => {
    if (!activityFocused) return;
    actions.updateSettings({ smsSeenAt: Date.now() });
    return () => actions.updateSettings({ smsSeenAt: Date.now() });
  }, [activityFocused]);
  return activityFocused ? 0 : count;
}

function Badge({ count, c }: { count: number; c: Colors }) {
  const label = badgeLabel(count);
  if (!label) return null;
  return (
    <Animated.View
      key={label}
      entering={ZoomIn.springify().damping(9)}
      exiting={ZoomOut.duration(140)}
      pointerEvents="none"
      style={{
        position: 'absolute',
        top: -6,
        right: -12,
        minWidth: 20,
        height: 20,
        paddingHorizontal: 5,
        borderRadius: 10,
        backgroundColor: BADGE_RED,
        borderWidth: 2,
        borderColor: c.navBg,
        alignItems: 'center',
        justifyContent: 'center',
      }}>
      <AppText style={{ color: '#FFFFFF', fontSize: 10, fontWeight: '800', lineHeight: 12 }}>{label}</AppText>
    </Animated.View>
  );
}

function TabItem({
  label,
  icon,
  focused,
  badge,
  onPress,
  onLayout,
  c,
  reduceMotion,
}: {
  label: string;
  icon: IconName;
  focused: boolean;
  badge: number;
  onPress: () => void;
  onLayout: (e: LayoutChangeEvent) => void;
  c: Colors;
  reduceMotion: boolean;
}) {
  const { t } = useT();
  const scale = useSharedValue(1);
  const lift = useSharedValue(0);
  useEffect(() => {
    if (reduceMotion) return;
    if (focused) {
      scale.set(withSequence(withTiming(0.78, { duration: 90 }), withSpring(1, { damping: 7, stiffness: 260 })));
      lift.set(withSequence(withTiming(-5, { duration: 120 }), withSpring(0, { damping: 9, stiffness: 200 })));
    }
  }, [focused, reduceMotion, scale, lift]);
  const iconStyle = useAnimatedStyle(() => ({ transform: [{ translateY: lift.get() }, { scale: scale.get() }] }));
  const color = focused ? c.onAccentPop : c.onNavBg;
  const a11yLabel = badge > 0 ? `${label}, ${t('smsBadgeA11y', { n: badge })}` : label;
  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityState={{ selected: focused }}
      accessibilityLabel={a11yLabel}
      onPress={onPress}
      onLayout={onLayout}
      style={{ flex: 1, minHeight: 52, alignItems: 'center', justifyContent: 'center', gap: 2 }}>
      <Animated.View style={iconStyle}>
        <Icon name={icon} size={22} color={color} />
        <Badge count={badge} c={c} />
      </Animated.View>
      <AppText numberOfLines={1} style={{ color, fontSize: 11, fontWeight: focused ? '800' : '600', opacity: focused ? 1 : 0.85 }}>
        {label}
      </AppText>
    </Pressable>
  );
}

function AddButton({ c, reduceMotion, label }: { c: Colors; reduceMotion: boolean; label: string }) {
  const spin = useSharedValue(0);
  const press = useSharedValue(1);
  const style = useAnimatedStyle(() => ({ transform: [{ scale: press.get() }, { rotate: `${spin.get()}deg` }] }));
  return (
    <View style={{ width: FAB_SIZE + 16, alignItems: 'center' }}>
      <Animated.View style={[{ marginTop: -FAB_SIZE / 2 - 4 }, style]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={label}
          onPressIn={() => {
            if (!reduceMotion) press.set(withSpring(0.9, SPRING));
          }}
          onPressOut={() => {
            if (!reduceMotion) press.set(withSpring(1, { damping: 8, stiffness: 300 }));
          }}
          onPress={() => {
            if (!reduceMotion) spin.set(withSequence(withTiming(90, { duration: 160 }), withTiming(0, { duration: 0 })));
            router.push('/add-cash');
          }}
          style={{
            width: FAB_SIZE,
            height: FAB_SIZE,
            borderRadius: FAB_SIZE / 2,
            backgroundColor: c.accentPop,
            alignItems: 'center',
            justifyContent: 'center',
            borderWidth: 4,
            borderColor: c.background,
            elevation: 10,
            shadowColor: c.accentPop,
            shadowOpacity: 0.45,
            shadowRadius: 12,
            shadowOffset: { width: 0, height: 4 },
          }}>
          <Icon name="plus" size={30} color={c.onAccentPop} />
        </Pressable>
      </Animated.View>
    </View>
  );
}

function TabBar({ state, navigateToTab, insets }: BottomTabBarProps) {
  const c = useColors();
  const amoled = useIsAmoled();
  const { t } = useT();
  const { maxWidth } = useResponsive();
  const reduceMotion = useReducedMotion();
  const focusedName = state.routes[state.index]?.name;
  const badge = useSmsBadge(focusedName === 'activity');

  const [boxes, setBoxes] = useState<Record<string, Box>>({});
  const indX = useSharedValue(0);
  const indW = useSharedValue(0);
  const indOpacity = useSharedValue(0);
  const active = focusedName ? boxes[focusedName] : undefined;
  useEffect(() => {
    if (!active) return;
    const x = active.x + IND_INSET;
    const w = Math.max(0, active.width - IND_INSET * 2);
    if (reduceMotion || indOpacity.get() === 0) {
      indX.set(x);
      indW.set(w);
    } else {
      indX.set(withSpring(x, SPRING));
      indW.set(withSpring(w, SPRING));
    }
    indOpacity.set(withTiming(1, { duration: 180 }));
  }, [active, reduceMotion, indX, indW, indOpacity]);
  const indicatorStyle = useAnimatedStyle(() => ({ opacity: indOpacity.get(), width: indW.get(), transform: [{ translateX: indX.get() }] }));

  const routes = state.routes.filter((r) => TABS[r.name]);
  const half = Math.ceil(routes.length / 2);
  const renderTab = (route: (typeof routes)[number]) => {
    const tab = TABS[route.name];
    const focused = route.name === focusedName;
    return (
      <TabItem
        key={route.key}
        label={t(tab.label)}
        icon={focused ? tab.iconActive : tab.icon}
        focused={focused}
        badge={route.name === 'activity' ? badge : 0}
        c={c}
        reduceMotion={reduceMotion}
        onPress={() => {
          if (!focused) navigateToTab(route.key);
        }}
        onLayout={(e) => {
          const { x, width } = e.nativeEvent.layout;
          setBoxes((b) => (b[route.name]?.x === x && b[route.name]?.width === width ? b : { ...b, [route.name]: { x, width } }));
        }}
      />
    );
  };

  return (
    <View style={{ backgroundColor: c.background, paddingHorizontal: 12, paddingTop: FAB_SIZE / 2 - 8, paddingBottom: Math.max(insets.bottom, 10) + 4 }}>
      <View
        accessibilityRole="tablist"
        style={{
          width: '100%',
          maxWidth: Math.min(maxWidth, 560),
          alignSelf: 'center',
          height: BAR_HEIGHT,
          borderRadius: BAR_HEIGHT / 2,
          backgroundColor: c.navBg,
          flexDirection: 'row',
          alignItems: 'center',
          paddingHorizontal: 6,
          borderWidth: amoled ? 1 : 0,
          borderColor: c.outlineVariant,
          elevation: 12,
          shadowColor: '#000',
          shadowOpacity: Platform.OS === 'web' ? 0.18 : 0.3,
          shadowRadius: 16,
          shadowOffset: { width: 0, height: 6 },
        }}>
        <Animated.View
          pointerEvents="none"
          style={[
            { position: 'absolute', left: 0, top: IND_INSET + 2, height: BAR_HEIGHT - (IND_INSET + 2) * 2, borderRadius: BAR_HEIGHT, backgroundColor: c.accentPop },
            indicatorStyle,
          ]}
        />
        {routes.slice(0, half).map(renderTab)}
        <AddButton c={c} reduceMotion={reduceMotion} label={t('tabAdd')} />
        {routes.slice(half).map(renderTab)}
      </View>
    </View>
  );
}

export default function TabsLayout() {
  return (
    <Tabs tabBar={(props) => <TabBar {...props} />} screenOptions={{ header: () => <AppBar /> }}>
      <Tabs.Screen name="index" />
      <Tabs.Screen name="activity" />
      <Tabs.Screen name="budgets" />
      <Tabs.Screen name="reports" />
    </Tabs>
  );
}
