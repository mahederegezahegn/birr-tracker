import { View } from 'react-native';
import Svg, { Circle, G } from 'react-native-svg';

import { radius, useColors } from '@/theme';

import { AppText } from './primitives';

export type DonutSlice = { value: number; color: string; label: string };

/** Ring chart; a small gap separates slices so each stays readable. */
export function Donut({ slices, size = 140, thickness = 18, centerTop, centerBottom }: { slices: DonutSlice[]; size?: number; thickness?: number; centerTop?: string; centerBottom?: string }) {
  const c = useColors();
  const r = (size - thickness) / 2;
  const circumference = 2 * Math.PI * r;
  const total = slices.reduce((a, s) => a + s.value, 0);
  const gap = slices.length > 1 ? 2 : 0;
  let offset = 0;
  return (
    <View style={{ width: size, height: size }} accessibilityRole="image" accessibilityLabel={slices.map((s) => `${s.label} ${Math.round((s.value / (total || 1)) * 100)}%`).join(', ')}>
      <Svg width={size} height={size}>
        <G rotation={-90} origin={`${size / 2}, ${size / 2}`}>
          <Circle cx={size / 2} cy={size / 2} r={r} stroke={c.surfaceContainerHigh} strokeWidth={thickness} fill="none" />
          {total > 0 &&
            slices.map((s) => {
              const len = (s.value / total) * circumference;
              const dash = Math.max(0, len - gap);
              const el = (
                <Circle
                  key={s.label}
                  cx={size / 2}
                  cy={size / 2}
                  r={r}
                  stroke={s.color}
                  strokeWidth={thickness}
                  fill="none"
                  strokeDasharray={`${dash} ${circumference - dash}`}
                  strokeDashoffset={-offset}
                />
              );
              offset += len;
              return el;
            })}
        </G>
      </Svg>
      <View style={{ position: 'absolute', inset: 0, alignItems: 'center', justifyContent: 'center' }}>
        {centerTop && (
          <AppText variant="caption" muted>
            {centerTop}
          </AppText>
        )}
        {centerBottom && <AppText variant="title">{centerBottom}</AppText>}
      </View>
    </View>
  );
}

/** Vertical bars; the last (current) bar is highlighted. */
export function Bars({ data, height = 120 }: { data: { label: string; value: number; valueLabel?: string }[]; height?: number }) {
  const c = useColors();
  const max = Math.max(1, ...data.map((d) => d.value));
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8, height: height + 22 }} accessibilityRole="image" accessibilityLabel={data.map((d) => `${d.label} ${d.valueLabel ?? d.value}`).join(', ')}>
      {data.map((d, i) => {
        const last = i === data.length - 1;
        return (
          <View key={d.label + i} style={{ flex: 1, alignItems: 'center', gap: 6 }}>
            <View
              style={{
                width: '100%',
                height: Math.max(4, (d.value / max) * height),
                backgroundColor: last ? c.primary : c.secondaryContainer,
                borderTopLeftRadius: radius.sm,
                borderTopRightRadius: radius.sm,
              }}
            />
            <AppText variant="caption" muted={!last} style={{ fontSize: 11, fontWeight: last ? '700' : '500' }}>
              {d.label}
            </AppText>
          </View>
        );
      })}
    </View>
  );
}

/** Two horizontal bars comparing income and expenses. */
export function CompareBars({ a, b }: { a: { label: string; value: number; color: string }; b: { label: string; value: number; color: string } }) {
  const max = Math.max(1, a.value, b.value);
  return (
    <View style={{ gap: 8 }}>
      {[a, b].map((x) => (
        <View key={x.label} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <View style={{ flex: 1, height: 10, borderRadius: 5, overflow: 'hidden' }}>
            <View style={{ width: `${(x.value / max) * 100}%`, height: '100%', backgroundColor: x.color, borderRadius: 5 }} />
          </View>
        </View>
      ))}
    </View>
  );
}
