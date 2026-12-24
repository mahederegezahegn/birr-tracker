import Svg, { Circle, Path } from 'react-native-svg';

/**
 * Birr Tracker mark: the Ethiopic letter ብ (first letter of ብር, "Birr") inside a coin ring.
 * The letter outline comes from Noto Sans Ethiopic Bold (SIL Open Font License), so it is the
 * real glyph, not a drawing. Same artwork as assets/images/icon.png and docs/design/logo-mark.svg.
 */
const GLYPH = 'M31.37 60.70L29.67 60.70L32.04 50.06L41.22 50.06L41.22 42.34Q41.22 38.09 42.71 34.87Q44.20 31.65 47.42 29.82Q50.64 28 55.93 28L55.93 28Q60.91 28 64.10 29.70Q67.29 31.40 68.81 34.65Q70.33 37.91 70.33 42.46L70.33 42.46L70.33 72L61.33 72L61.33 42.77Q61.33 39.24 60.06 37.36Q58.78 35.48 55.68 35.48L55.68 35.48Q53.62 35.48 52.40 36.42Q51.19 37.36 50.70 39Q50.21 40.64 50.21 42.83L50.21 42.83L50.21 72L41.22 72L41.22 56.26L37.57 56.26Q36.42 58.93 34.78 59.81Q33.14 60.70 31.37 60.70L31.37 60.70Z';

export function LogoMark({ size = 32, color, background }: { size?: number; color: string; background?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100" accessibilityRole="image" accessibilityLabel="Birr Tracker logo">
      {background && <Circle cx={50} cy={50} r={50} fill={background} />}
      <Circle cx={50} cy={50} r={background ? 36 : 44} fill="none" stroke={color} strokeWidth={background ? 6 : 7} />
      <Path d={GLYPH} fill={color} transform={background ? 'translate(50 50) scale(0.8) translate(-50 -50)' : undefined} />
    </Svg>
  );
}
