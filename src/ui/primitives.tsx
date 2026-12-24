import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useEffect, useState, type ComponentProps, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Animated,
  Easing,
  Platform,
  Pressable,
  Switch,
  Text,
  View,
  type PressableProps,
  type StyleProp,
  type TextProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native';

import { radius, space, useColors, type Colors } from '@/theme';

export type IconName = ComponentProps<typeof MaterialCommunityIcons>['name'];

export function Icon({ name, size = 20, color, style }: { name: IconName | string; size?: number; color?: string; style?: StyleProp<TextStyle> }) {
  const c = useColors();
  return <MaterialCommunityIcons name={name as IconName} size={size} color={color ?? c.text} style={style} />;
}

const variants = {
  display: { fontSize: 32, fontWeight: '700', letterSpacing: -0.5 },
  headline: { fontSize: 24, fontWeight: '700', letterSpacing: -0.3 },
  title: { fontSize: 18, fontWeight: '700' },
  subtitle: { fontSize: 16, fontWeight: '600' },
  body: { fontSize: 15, fontWeight: '400' },
  label: { fontSize: 14, fontWeight: '600' },
  caption: { fontSize: 12, fontWeight: '500' },
  mono: { fontSize: 12, fontFamily: 'monospace' },
} as const satisfies Record<string, TextStyle>;

export type TextVariant = keyof typeof variants;

export function AppText({
  variant = 'body',
  color,
  muted,
  style,
  ...rest
}: TextProps & { variant?: TextVariant; color?: string; muted?: boolean }) {
  const c = useColors();
  return <Text {...rest} style={[variants[variant], { color: color ?? (muted ? c.textMuted : c.text) }, style]} />;
}

export function Card({ children, style, onPress, tone = 'default' }: { children: ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void; tone?: 'default' | 'container' | 'primary' }) {
  const c = useColors();
  const bg = tone === 'primary' ? c.primaryContainer : tone === 'container' ? c.surfaceContainer : c.surfaceBright;
  const base: ViewStyle = { backgroundColor: bg, borderRadius: radius.lg, padding: space.lg, borderWidth: tone === 'default' ? 1 : 0, borderColor: c.outlineVariant };
  if (!onPress) return <View style={[base, style]}>{children}</View>;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [base, pressed && { opacity: 0.85 }, style]}>
      {children}
    </Pressable>
  );
}

type ButtonKind = 'filled' | 'tonal' | 'outline' | 'text' | 'danger';

export function Button({
  label,
  onPress,
  kind = 'filled',
  icon,
  disabled,
  loading,
  style,
  compact,
}: {
  label: string;
  onPress?: () => void;
  kind?: ButtonKind;
  icon?: IconName;
  disabled?: boolean;
  loading?: boolean;
  style?: StyleProp<ViewStyle>;
  compact?: boolean;
}) {
  const c = useColors();
  const palette: Record<ButtonKind, { bg: string; fg: string; border?: string }> = {
    filled: { bg: c.primary, fg: c.onPrimary },
    tonal: { bg: c.secondaryContainer, fg: c.onSecondaryContainer },
    outline: { bg: 'transparent', fg: c.text, border: c.outline },
    text: { bg: 'transparent', fg: c.primary },
    danger: { bg: c.errorContainer, fg: c.onErrorContainer },
  };
  const p = palette[kind];
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
      style={({ pressed }) => [
        {
          backgroundColor: p.bg,
          borderRadius: radius.pill,
          paddingVertical: compact ? 8 : 14,
          paddingHorizontal: compact ? 14 : 20,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 8,
          borderWidth: p.border ? 1 : 0,
          borderColor: p.border,
          minHeight: compact ? 36 : 48,
        },
        (pressed || disabled) && { opacity: disabled ? 0.45 : 0.8 },
        style,
      ]}>
      {loading ? <ActivityIndicator color={p.fg} /> : icon ? <Icon name={icon} size={18} color={p.fg} /> : null}
      <AppText variant="label" color={p.fg}>
        {label}
      </AppText>
    </Pressable>
  );
}

export function IconButton({ icon, onPress, label, color, style }: { icon: IconName; onPress?: () => void; label: string; color?: string; style?: StyleProp<ViewStyle> }) {
  const c = useColors();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={8}
      style={({ pressed }) => [{ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' }, pressed && { backgroundColor: c.surfaceContainer }, style]}>
      <Icon name={icon} size={22} color={color ?? c.text} />
    </Pressable>
  );
}

export function Chip({ label, selected, onPress, icon, trailingIcon }: { label: string; selected?: boolean; onPress?: () => void; icon?: IconName; trailingIcon?: IconName }) {
  const c = useColors();
  const fg = selected ? c.onPrimary : c.text;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: !!selected }}
      style={({ pressed }) => [
        {
          flexDirection: 'row',
          alignItems: 'center',
          gap: 4,
          paddingVertical: 7,
          paddingHorizontal: 12,
          borderRadius: radius.pill,
          backgroundColor: selected ? c.primary : c.surfaceBright,
          borderWidth: 1,
          borderColor: selected ? c.primary : c.outlineVariant,
        },
        pressed && { opacity: 0.8 },
      ]}>
      {selected && !icon ? <Icon name="check" size={14} color={fg} /> : icon ? <Icon name={icon} size={14} color={fg} /> : null}
      <AppText variant="caption" color={fg} style={{ fontSize: 13 }}>
        {label}
      </AppText>
      {trailingIcon && <Icon name={trailingIcon} size={14} color={fg} />}
    </Pressable>
  );
}

export function Pill({ label, tone = 'neutral' }: { label: string; tone?: 'neutral' | 'success' | 'warning' | 'error' | 'primary' }) {
  const c = useColors();
  const map = {
    neutral: [c.surfaceContainer, c.textMuted],
    success: [c.secondaryContainer, c.onSecondaryContainer],
    warning: [c.warningContainer, c.onWarningContainer],
    error: [c.errorContainer, c.onErrorContainer],
    primary: [c.onPrimaryContainer, c.primaryContainer],
  } as const;
  const [bg, fg] = map[tone];
  return (
    <View style={{ backgroundColor: bg, borderRadius: radius.pill, paddingHorizontal: 8, paddingVertical: 3, alignSelf: 'flex-start' }}>
      <AppText variant="caption" color={fg} style={{ fontSize: 11, fontWeight: '700' }}>
        {label}
      </AppText>
    </View>
  );
}

export function ProgressBar({ ratio, color, track, height = 8 }: { ratio: number; color?: string; track?: string; height?: number }) {
  const c = useColors();
  const pct = Math.max(0, Math.min(1, ratio));
  const [width] = useState(() => new Animated.Value(pct));
  useEffect(() => {
    // Animate the fill whenever the ratio changes (e.g. after a new SMS is imported).
    Animated.timing(width, { toValue: pct, duration: 600, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
  }, [pct, width]);
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: 100, now: Math.round(pct * 100) }}
      style={{ height, borderRadius: height, backgroundColor: track ?? c.surfaceContainerHigh, overflow: 'hidden' }}>
      <Animated.View
        style={{
          width: width.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }),
          height: '100%',
          borderRadius: height,
          backgroundColor: color ?? c.primary,
        }}
      />
    </View>
  );
}

/** Scales a pressable slightly on press for tactile feedback. Native driver on device, off on web. */
export function PressScale({ children, onPress, style, accessibilityLabel, disabled }: { children: ReactNode; onPress?: () => void; style?: StyleProp<ViewStyle>; accessibilityLabel?: string; disabled?: boolean }) {
  const [scale] = useState(() => new Animated.Value(1));
  const native = Platform.OS !== 'web';
  const to = (v: number) => Animated.spring(scale, { toValue: v, useNativeDriver: native, speed: 30, bounciness: 0 }).start();
  return (
    <Animated.View style={[style, { transform: [{ scale }] }]}>
      <Pressable
        onPress={onPress}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        onPressIn={() => to(0.98)}
        onPressOut={() => to(1)}>
        {children}
      </Pressable>
    </Animated.View>
  );
}

/** Fades and slides children in once on mount, optionally delayed so sections cascade. */
export function FadeIn({ children, delay = 0, style }: { children: ReactNode; delay?: number; style?: StyleProp<ViewStyle> }) {
  const native = Platform.OS !== 'web';
  const [progress] = useState(() => new Animated.Value(0));
  useEffect(() => {
    Animated.timing(progress, { toValue: 1, duration: 380, delay, easing: Easing.out(Easing.cubic), useNativeDriver: native }).start();
  }, [delay, native, progress]);
  return (
    <Animated.View
      style={[
        style,
        {
          opacity: progress,
          transform: [{ translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [12, 0] }) }],
        },
      ]}>
      {children}
    </Animated.View>
  );
}

export function levelColor(c: Colors, level: 'ok' | 'near' | 'over') {
  return level === 'over' ? c.error : level === 'near' ? c.warning : c.primary;
}

export function SectionHeader({ title, action, onAction }: { title: string; action?: string; onAction?: () => void }) {
  const c = useColors();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: space.lg, marginBottom: space.sm }}>
      <AppText variant="title">{title}</AppText>
      {action && (
        <Pressable onPress={onAction} hitSlop={8} accessibilityRole="button">
          <AppText variant="label" color={c.primary}>
            {action}
          </AppText>
        </Pressable>
      )}
    </View>
  );
}

export function Banner({ icon, title, subtitle, tone, onPress }: { icon: IconName; title: string; subtitle?: string; tone: 'warning' | 'error'; onPress?: () => void }) {
  const c = useColors();
  const bg = tone === 'warning' ? c.warningContainer : c.errorContainer;
  const fg = tone === 'warning' ? c.onWarningContainer : c.onErrorContainer;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: bg, borderRadius: radius.md, padding: space.md }, pressed && { opacity: 0.85 }]}>
      <Icon name={icon} size={20} color={fg} />
      <View style={{ flex: 1 }}>
        <AppText variant="label" color={fg}>
          {title}
        </AppText>
        {subtitle && (
          <AppText variant="caption" color={fg} style={{ opacity: 0.85 }}>
            {subtitle}
          </AppText>
        )}
      </View>
      <Icon name="chevron-right" size={20} color={fg} />
    </Pressable>
  );
}

export function ListRow({
  title,
  subtitle,
  icon,
  right,
  onPress,
  danger,
}: {
  title: string;
  subtitle?: string;
  icon?: IconName;
  right?: ReactNode;
  onPress?: PressableProps['onPress'];
  danger?: boolean;
}) {
  const c = useColors();
  const content = (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingHorizontal: space.lg, minHeight: 56 }}>
      {icon && <Icon name={icon} size={22} color={danger ? c.error : c.textMuted} />}
      <View style={{ flex: 1 }}>
        <AppText variant="label" color={danger ? c.error : undefined}>
          {title}
        </AppText>
        {subtitle && (
          <AppText variant="caption" muted>
            {subtitle}
          </AppText>
        )}
      </View>
      {right ?? (onPress ? <Icon name="chevron-right" size={20} color={c.textMuted} /> : null)}
    </View>
  );
  if (!onPress) return content;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => pressed && { backgroundColor: c.surfaceContainer }}>
      {content}
    </Pressable>
  );
}

export function SwitchRow({ title, subtitle, icon, value, onValueChange }: { title: string; subtitle?: string; icon?: IconName; value: boolean; onValueChange: (v: boolean) => void }) {
  const c = useColors();
  return (
    <ListRow
      title={title}
      subtitle={subtitle}
      icon={icon}
      right={
        <Switch
          value={value}
          onValueChange={onValueChange}
          trackColor={{ true: c.primary, false: c.outlineVariant }}
          thumbColor={c.surfaceBright}
          accessibilityLabel={title}
        />
      }
    />
  );
}

export function Group({ title, children }: { title?: string; children: ReactNode }) {
  const c = useColors();
  return (
    <View style={{ marginTop: space.lg }}>
      {title && (
        <AppText variant="caption" muted style={{ marginBottom: 6, marginLeft: 4, textTransform: 'uppercase', letterSpacing: 0.6 }}>
          {title}
        </AppText>
      )}
      <View style={{ backgroundColor: c.surfaceBright, borderRadius: radius.lg, borderWidth: 1, borderColor: c.outlineVariant, overflow: 'hidden' }}>{children}</View>
    </View>
  );
}

export function Divider() {
  const c = useColors();
  return <View style={{ height: 1, backgroundColor: c.outlineVariant, marginLeft: space.lg }} />;
}

export function Segmented<T extends string | number>({ options, value, onChange }: { options: { value: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  const c = useColors();
  return (
    <View style={{ flexDirection: 'row', backgroundColor: c.surfaceContainer, borderRadius: radius.pill, padding: 3 }}>
      {options.map((o) => {
        const selected = o.value === value;
        return (
          <Pressable
            key={String(o.value)}
            onPress={() => onChange(o.value)}
            accessibilityRole="button"
            accessibilityState={{ selected }}
            style={{ flex: 1, paddingVertical: 8, borderRadius: radius.pill, alignItems: 'center', backgroundColor: selected ? c.primary : 'transparent' }}>
            <AppText variant="caption" color={selected ? c.onPrimary : c.text} style={{ fontSize: 13 }}>
              {o.label}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

export function EmptyState({ icon, title, body, children }: { icon: IconName; title: string; body?: string; children?: ReactNode }) {
  const c = useColors();
  return (
    <View style={{ alignItems: 'center', padding: space.xl, gap: space.sm }}>
      <View style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: c.secondaryContainer, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name={icon} size={26} color={c.onSecondaryContainer} />
      </View>
      <AppText variant="title" style={{ textAlign: 'center' }}>
        {title}
      </AppText>
      {body && (
        <AppText muted style={{ textAlign: 'center' }}>
          {body}
        </AppText>
      )}
      {children}
    </View>
  );
}
