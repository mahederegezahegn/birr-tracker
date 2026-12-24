import { useEffect, type ReactNode } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import Animated, {
  Easing,
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

/**
 * Reusable "3D" entrances built on reanimated. Both respect the system reduce-motion setting
 * (content just appears) and run on the UI thread, so they are cheap inside lists.
 */

type EntranceProps = {
  children: ReactNode;
  /** Delay before the entrance starts, in ms (use index * 60 for a staggered list). */
  delay?: number;
  style?: StyleProp<ViewStyle>;
};

/** A card that tilts up into place: starts leaning back (rotateX 25deg) and lower, then settles. */
export function Tilt3D({ children, delay = 0, style, from = 25 }: EntranceProps & { from?: number }) {
  const reduced = useReducedMotion();
  const p = useSharedValue(reduced ? 1 : 0);

  useEffect(() => {
    if (reduced) {
      p.value = 1;
      return;
    }
    p.value = withDelay(delay, withSpring(1, { damping: 14, stiffness: 120, mass: 0.9 }));
  }, [delay, reduced, p]);

  const animated = useAnimatedStyle(() => ({
    opacity: interpolate(p.value, [0, 0.6], [0, 1], 'clamp'),
    transform: [
      { perspective: 800 },
      { translateY: interpolate(p.value, [0, 1], [28, 0]) },
      { rotateX: `${interpolate(p.value, [0, 1], [from, 0])}deg` },
      { scale: interpolate(p.value, [0, 1], [0.94, 1]) },
    ],
  }));

  return <Animated.View style={[style, animated]}>{children}</Animated.View>;
}

/** Flips content in around the Y axis, like turning over a card. */
export function FlipIn({ children, delay = 0, style, duration = 520 }: EntranceProps & { duration?: number }) {
  const reduced = useReducedMotion();
  const p = useSharedValue(reduced ? 1 : 0);

  useEffect(() => {
    if (reduced) {
      p.value = 1;
      return;
    }
    p.value = withDelay(delay, withTiming(1, { duration, easing: Easing.out(Easing.back(1.4)) }));
  }, [delay, duration, reduced, p]);

  const animated = useAnimatedStyle(() => ({
    opacity: interpolate(p.value, [0, 0.35], [0, 1], 'clamp'),
    transform: [{ perspective: 900 }, { rotateY: `${interpolate(p.value, [0, 1], [-90, 0])}deg` }],
  }));

  return <Animated.View style={[style, animated]}>{children}</Animated.View>;
}
