import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  cancelAnimation,
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import Svg, { Circle, Defs, LinearGradient, RadialGradient, Rect, Stop } from 'react-native-svg';

import { useT } from '@/i18n';
import { LogoMark } from '@/ui/Logo';

/**
 * In-app splash shown over everything from the first JS frame until the store is ready and at
 * least MIN_MS have passed. The native splash (app.json expo-splash-screen) uses the same
 * #00381B background, so the hand-over is seamless. Content: a 3D Birr coin spinning on its
 * Y axis (front: the ብ mark, back: "ETB", rim and shading follow the angle), a pulsing lime ring,
 * rising sparkles, and the app name sliding up. Exit: the coin zooms toward the viewer while the
 * overlay fades. Reduce-motion: static coin, quick fade.
 */

const BG = '#00381B';
const BG_EDGE = '#00230F';
const MINT = '#A6F2B9';
const LIME = '#A3E635';
const RIM = '#4E9F63';

const MIN_MS = 1600;
const MIN_MS_REDUCED = 300;
const EXIT_MS = 520;
const COIN = 128;
const RING = 260;

// Fixed (not random) so renders stay pure: x offset from centre, size, start delay, duration, drift.
const SPARKS = [
  { x: -110, s: 4, d: 0, t: 2600, dx: 14 },
  { x: -70, s: 3, d: 900, t: 2200, dx: -10 },
  { x: -30, s: 5, d: 400, t: 3000, dx: 8 },
  { x: 20, s: 3, d: 1500, t: 2400, dx: -14 },
  { x: 60, s: 4, d: 200, t: 2800, dx: 10 },
  { x: 100, s: 3, d: 1100, t: 2300, dx: -8 },
  { x: -90, s: 2, d: 1800, t: 2000, dx: 6 },
  { x: 85, s: 5, d: 700, t: 3200, dx: -12 },
  { x: -5, s: 2, d: 1300, t: 2100, dx: 12 },
  { x: 125, s: 2, d: 500, t: 2700, dx: -6 },
];

type Phase = 'show' | 'exit' | 'done';

export function AnimatedSplash({ ready }: { ready: boolean }) {
  const { t } = useT();
  const reduced = useReducedMotion();
  const [phase, setPhase] = useState<Phase>('show');
  const startedAt = useRef(0);

  const intro = useSharedValue(0); // 0 → 1 entrance
  const spin = useSharedValue(0); // degrees, keeps growing
  const pulse = useSharedValue(0); // 0 ↔ 1 ring glow
  const exit = useSharedValue(0); // 0 → 1 exit

  // Entrance + idle loops.
  useEffect(() => {
    startedAt.current = Date.now();
    if (reduced) {
      intro.value = 1;
      return;
    }
    intro.value = withSpring(1, { damping: 13, stiffness: 90 });
    spin.value = withSequence(
      // A fast first flip that eases into a steady spin.
      withTiming(360, { duration: 900, easing: Easing.out(Easing.cubic) }),
      withRepeat(withTiming(360 + 360 * 1000, { duration: 2400 * 1000, easing: Easing.linear }), -1),
    );
    pulse.value = withRepeat(withTiming(1, { duration: 1100, easing: Easing.inOut(Easing.sin) }), -1, true);
    return () => {
      cancelAnimation(spin);
      cancelAnimation(pulse);
    };
  }, [reduced, intro, spin, pulse]);

  // Leave once ready and the minimum time has passed.
  useEffect(() => {
    if (!ready || phase !== 'show') return;
    const min = reduced ? MIN_MS_REDUCED : MIN_MS;
    const wait = Math.max(0, min - (Date.now() - startedAt.current));
    const timer = setTimeout(() => setPhase('exit'), wait);
    return () => clearTimeout(timer);
  }, [ready, phase, reduced]);

  useEffect(() => {
    if (phase !== 'exit') return;
    const duration = reduced ? 200 : EXIT_MS;
    exit.value = withTiming(1, { duration, easing: Easing.in(Easing.cubic) });
    const timer = setTimeout(() => setPhase('done'), duration + 40);
    return () => clearTimeout(timer);
  }, [phase, reduced, exit]);

  const rootStyle = useAnimatedStyle(() => ({
    opacity: interpolate(exit.value, [0.3, 1], [1, 0], 'clamp'),
  }));
  const bgStyle = useAnimatedStyle(() => ({ opacity: interpolate(intro.value, [0, 1], [0, 1], 'clamp') }));
  const stageStyle = useAnimatedStyle(() => ({
    transform: [{ scale: interpolate(exit.value, [0, 1], [1, 1.12]) }],
  }));
  const ringStyle = useAnimatedStyle(() => ({
    opacity: interpolate(intro.value, [0, 1], [0, 1], 'clamp') * interpolate(pulse.value, [0, 1], [0.55, 1]),
    transform: [{ scale: interpolate(intro.value, [0, 1], [0.6, 1]) * interpolate(pulse.value, [0, 1], [0.96, 1.06]) }],
  }));
  const orbitStyle = useAnimatedStyle(() => ({
    opacity: interpolate(intro.value, [0.4, 1], [0, 0.8], 'clamp'),
    transform: [{ rotate: `${-spin.value / 3}deg` }],
  }));
  const coinStyle = useAnimatedStyle(() => ({
    opacity: interpolate(intro.value, [0, 0.4], [0, 1], 'clamp'),
    transform: [
      { perspective: 800 },
      { translateY: interpolate(intro.value, [0, 1], [-60, 0]) + interpolate(pulse.value, [0, 1], [3, -3]) },
      { scale: interpolate(intro.value, [0, 1], [0.4, 1]) * interpolate(exit.value, [0, 1], [1, 3.2]) },
      { rotateY: `${spin.value}deg` },
    ],
  }));
  const titleStyle = useAnimatedStyle(() => ({
    opacity: interpolate(intro.value, [0.5, 1], [0, 1], 'clamp'),
    transform: [{ translateY: interpolate(intro.value, [0, 1], [24, 0]) + interpolate(exit.value, [0, 1], [0, 30]) }],
  }));

  if (phase === 'done') return null;

  return (
    <Animated.View
      style={[StyleSheet.absoluteFill, styles.root, rootStyle]}
      pointerEvents={phase === 'exit' ? 'none' : 'auto'}
      accessibilityRole="progressbar"
      accessibilityLabel={t('appName')}
    >
      <Animated.View style={[StyleSheet.absoluteFill, bgStyle]} pointerEvents="none">
        <Svg width="100%" height="100%">
          <Defs>
            <RadialGradient id="splashBg" cx="50%" cy="45%" r="75%">
              <Stop offset="0" stopColor={BG} />
              <Stop offset="1" stopColor={BG_EDGE} />
            </RadialGradient>
          </Defs>
          <Rect x="0" y="0" width="100%" height="100%" fill="url(#splashBg)" />
        </Svg>
      </Animated.View>

      <Animated.View style={[styles.stage, stageStyle]}>
        <View style={styles.ringBox}>
          {!reduced && SPARKS.map((p, i) => <Spark key={i} {...p} exit={exit} />)}
          <Animated.View style={[StyleSheet.absoluteFill, ringStyle]} pointerEvents="none">
            <Svg width={RING} height={RING}>
              <Defs>
                <RadialGradient id="splashGlow" cx="50%" cy="50%" r="50%">
                  <Stop offset="0.45" stopColor={LIME} stopOpacity="0" />
                  <Stop offset="0.62" stopColor={LIME} stopOpacity="0.35" />
                  <Stop offset="0.7" stopColor={MINT} stopOpacity="0.12" />
                  <Stop offset="1" stopColor={MINT} stopOpacity="0" />
                </RadialGradient>
              </Defs>
              <Circle cx={RING / 2} cy={RING / 2} r={RING / 2} fill="url(#splashGlow)" />
              <Circle cx={RING / 2} cy={RING / 2} r={RING * 0.31} fill="none" stroke={LIME} strokeWidth={2.5} strokeOpacity={0.9} />
            </Svg>
          </Animated.View>
          <Animated.View style={[StyleSheet.absoluteFill, orbitStyle]} pointerEvents="none">
            <Svg width={RING} height={RING}>
              <Circle
                cx={RING / 2}
                cy={RING / 2}
                r={RING * 0.4}
                fill="none"
                stroke={MINT}
                strokeWidth={1.5}
                strokeDasharray="2 10"
                strokeLinecap="round"
              />
              <Circle cx={RING / 2} cy={RING * 0.1} r={4} fill={LIME} />
            </Svg>
          </Animated.View>
          <Animated.View style={[styles.coin, coinStyle]}>
            <Coin spin={spin} />
          </Animated.View>
        </View>

        <Animated.View style={[styles.titleBox, titleStyle]}>
          <Animated.Text style={styles.title}>{t('appName')}</Animated.Text>
          <View style={styles.pill}>
            <Animated.Text style={styles.pillText}>{t('splashPill')}</Animated.Text>
          </View>
          <Animated.Text style={styles.tagline}>{t('offlineEncrypted')}</Animated.Text>
        </Animated.View>
      </Animated.View>
    </Animated.View>
  );
}

/** The coin's faces. Which face shows, the rim offset and the edge shading follow the spin angle. */
function Coin({ spin }: { spin: SharedValue<number> }) {
  const frontStyle = useAnimatedStyle(() => {
    const a = (((spin.value % 360) + 360) % 360) * (Math.PI / 180);
    return { opacity: Math.cos(a) >= 0 ? 1 : 0 };
  });
  const backStyle = useAnimatedStyle(() => {
    const a = (((spin.value % 360) + 360) % 360) * (Math.PI / 180);
    return { opacity: Math.cos(a) < 0 ? 1 : 0 };
  });
  // Rim peeks out on the side turning away, so the coin reads as a thick disc.
  const rimStyle = useAnimatedStyle(() => {
    const a = spin.value * (Math.PI / 180);
    return { transform: [{ translateX: Math.sin(a) * 7 }] };
  });
  // Darken as the face turns edge-on; a light sheen slides across when it faces us.
  const shadeStyle = useAnimatedStyle(() => {
    const a = spin.value * (Math.PI / 180);
    return { opacity: 0.55 * (1 - Math.abs(Math.cos(a))) };
  });
  const sheenStyle = useAnimatedStyle(() => {
    const a = spin.value * (Math.PI / 180);
    return { opacity: 0.35 * Math.max(0, Math.cos(a)) ** 6, transform: [{ translateX: Math.sin(a) * -40 }, { rotate: '20deg' }] };
  });

  return (
    <>
      <Animated.View style={[styles.face, styles.rim, rimStyle]} />
      <View style={[styles.face, styles.faceClip]}>
        <Svg width={COIN} height={COIN} style={StyleSheet.absoluteFill}>
          <Defs>
            <LinearGradient id="coinFace" x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0" stopColor="#D9F99D" />
              <Stop offset="0.5" stopColor={MINT} />
              <Stop offset="1" stopColor={LIME} />
            </LinearGradient>
          </Defs>
          <Circle cx={COIN / 2} cy={COIN / 2} r={COIN / 2} fill="url(#coinFace)" />
          <Circle cx={COIN / 2} cy={COIN / 2} r={COIN / 2 - 7} fill="none" stroke={BG} strokeOpacity={0.25} strokeWidth={2} />
        </Svg>
        <Animated.View style={[styles.center, frontStyle]}>
          <LogoMark size={COIN * 0.72} color={BG} />
        </Animated.View>
        <Animated.View style={[styles.center, backStyle]}>
          {/* Mirrored back so "ETB" reads correctly when the coin shows its reverse. */}
          <View style={{ transform: [{ scaleX: -1 }], alignItems: 'center' }}>
            <Animated.Text style={styles.back}>ETB</Animated.Text>
            <Animated.Text style={styles.backSub}>ብር</Animated.Text>
          </View>
        </Animated.View>
        <Animated.View style={[styles.sheen, sheenStyle]} />
        <Animated.View style={[StyleSheet.absoluteFill, styles.shade, shadeStyle]} />
      </View>
    </>
  );
}

function Spark({ x, s, d, t, dx, exit }: (typeof SPARKS)[number] & { exit: SharedValue<number> }) {
  const p = useSharedValue(0);
  useEffect(() => {
    p.value = withDelay(d, withRepeat(withTiming(1, { duration: t, easing: Easing.out(Easing.quad) }), -1));
    return () => cancelAnimation(p);
  }, [p, d, t]);
  const style = useAnimatedStyle(() => ({
    opacity: interpolate(p.value, [0, 0.15, 0.7, 1], [0, 1, 0.8, 0]) * (1 - exit.value),
    transform: [
      { translateX: x + interpolate(p.value, [0, 1], [0, dx]) },
      { translateY: interpolate(p.value, [0, 1], [90, -150]) },
      { scale: interpolate(p.value, [0, 0.5, 1], [0.4, 1.2, 0.6]) },
    ],
  }));
  return (
    <Animated.View
      pointerEvents="none"
      style={[styles.spark, { width: s, height: s, borderRadius: s / 2, backgroundColor: s >= 4 ? LIME : MINT }, style]}
    />
  );
}

const styles = StyleSheet.create({
  root: { backgroundColor: BG, zIndex: 1000, elevation: 1000, alignItems: 'center', justifyContent: 'center' },
  stage: { alignItems: 'center', gap: 28 },
  ringBox: { width: RING, height: RING, alignItems: 'center', justifyContent: 'center' },
  coin: { width: COIN, height: COIN },
  face: { position: 'absolute', width: COIN, height: COIN, borderRadius: COIN / 2 },
  faceClip: { overflow: 'hidden' },
  rim: { backgroundColor: RIM },
  center: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, alignItems: 'center', justifyContent: 'center' },
  back: { color: BG, fontSize: 34, fontWeight: '900', letterSpacing: 2 },
  backSub: { color: BG, fontSize: 16, fontWeight: '700', opacity: 0.7 },
  sheen: { position: 'absolute', top: -20, left: COIN / 2 - 14, width: 28, height: COIN + 40, backgroundColor: '#FFFFFF' },
  shade: { backgroundColor: '#001A0C' },
  spark: { position: 'absolute', left: RING / 2, top: RING / 2 },
  titleBox: { alignItems: 'center', gap: 10 },
  title: { color: '#FFFFFF', fontSize: 30, fontWeight: '800', letterSpacing: 0.5 },
  pill: {
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(163, 230, 53, 0.5)',
    backgroundColor: 'rgba(163, 230, 53, 0.12)',
  },
  pillText: { color: LIME, fontSize: 11, fontWeight: '700', letterSpacing: 2 },
  tagline: { color: MINT, fontSize: 13, opacity: 0.75 },
});
