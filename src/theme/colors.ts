import type { AccentKey } from '@/data/types';

/**
 * Palette taken from the Stitch "Birr Tracker Design System" (Material 3 tones).
 * `palette.light` / `palette.dark` are the original forest-green themes; every other theme is
 * built from them by `buildColors(mode, accent)` (AMOLED base + accent overrides).
 */
const light = {
  primary: '#00381B',
  onPrimary: '#FFFFFF',
  heroBg: '#00381B',
  heroText: '#FFFFFF',
  primaryContainer: '#14532D',
  onPrimaryContainer: '#A6F2B9',
  secondary: '#4D6451',
  secondaryContainer: '#CCE7CE',
  onSecondaryContainer: '#0A2012',
  background: '#F8FAF4',
  surface: '#F8FAF4',
  surfaceBright: '#FFFFFF',
  surfaceContainer: '#ECEFE9',
  surfaceContainerHigh: '#E6E9E3',
  text: '#191C19',
  textMuted: '#5B635C',
  outline: '#717970',
  outlineVariant: '#C0C9BE',
  success: '#1E7A3E',
  warning: '#92400E',
  warningContainer: '#FEF3C7',
  onWarningContainer: '#78350F',
  error: '#BA1A1A',
  errorContainer: '#FFDAD6',
  onErrorContainer: '#93000A',
  credit: '#1E7A3E',
  debit: '#191C19',
  chart: ['#00381B', '#BA1A1A', '#B45309', '#4D6451', '#6B8F71', '#A3B8A6'],
  scrim: 'rgba(0,0,0,0.4)',
  /** Vivid accent for the active tab pill, the "+" button and selection rings. */
  accentPop: '#C6F432',
  onAccentPop: '#00381B',
  /** Floating bottom navigation bar. */
  navBg: '#00381B',
  onNavBg: '#D7F5DF',
};

const dark: typeof light = {
  primary: '#8DD5A0',
  onPrimary: '#00391B',
  heroBg: '#1C5C34',
  heroText: '#E8F5EC',
  primaryContainer: '#1C5C34',
  onPrimaryContainer: '#C8F5D3',
  secondary: '#B3CCB5',
  secondaryContainer: '#2B4A33',
  onSecondaryContainer: '#CCE7CE',
  background: '#101411',
  surface: '#101411',
  surfaceBright: '#1B201C',
  surfaceContainer: '#1C211D',
  surfaceContainerHigh: '#262B27',
  text: '#E1E4DE',
  textMuted: '#A3ADA4',
  outline: '#8A938A',
  outlineVariant: '#404941',
  success: '#8DD5A0',
  warning: '#FBBF24',
  warningContainer: '#7C3A0E',
  onWarningContainer: '#FFE9C7',
  error: '#FFB4AB',
  errorContainer: '#93000A',
  onErrorContainer: '#FFDAD6',
  credit: '#8DD5A0',
  debit: '#E1E4DE',
  chart: ['#8DD5A0', '#FFB4AB', '#FBBF24', '#B3CCB5', '#6B8F71', '#4D6451'],
  scrim: 'rgba(0,0,0,0.6)',
  accentPop: '#C6F432',
  onAccentPop: '#00381B',
  navBg: '#1C5C34',
  onNavBg: '#D7F5DF',
};

/** True-black base for OLED screens: pure black surfaces, near-black containers. */
const amoled: typeof light = {
  ...dark,
  background: '#000000',
  surface: '#000000',
  surfaceBright: '#0B0B0B',
  surfaceContainer: '#121212',
  surfaceContainerHigh: '#1A1A1A',
  outlineVariant: '#2C2F2C',
  textMuted: '#A8B0A9',
  scrim: 'rgba(0,0,0,0.75)',
  navBg: '#101010',
};

export const palette = { light, dark, amoled } as const;

/** Logo colours: the same in every theme (see docs/design/brand-logo-board.png). */
export const brand = { deep: '#00381B', mint: '#A6F2B9' } as const;

/** Mode for status bar / navigation theme. AMOLED counts as dark. */
export type ThemeMode = 'light' | 'dark';
/** Mode that picks the palette. */
export type PaletteMode = 'light' | 'dark' | 'amoled';
export type Colors = Omit<typeof light, 'chart'> & { chart: readonly [string, string, string, string, string, string] };

type AccentTones = {
  /** Display name in the theme picker (brand-ish names, the same in both languages). */
  name: string;
  pop: string;
  onPop: string;
  light: { primary: string; container: string; onContainer: string; secondary: string; secContainer: string; onSec: string };
  dark: { primary: string; onPrimary: string; hero: string; heroText: string; onContainer: string; secondary: string; secContainer: string; onSec: string };
};

/** Accent families. Keys stay stable (they are saved in settings); names follow the Stitch mock. */
export const accents: Record<AccentKey, AccentTones> = {
  forest: {
    name: 'Lime',
    pop: '#C6F432',
    onPop: '#00381B',
    light: { primary: '#00381B', container: '#14532D', onContainer: '#A6F2B9', secondary: '#4D6451', secContainer: '#CCE7CE', onSec: '#0A2012' },
    dark: { primary: '#8DD5A0', onPrimary: '#00391B', hero: '#1C5C34', heroText: '#E8F5EC', onContainer: '#C8F5D3', secondary: '#B3CCB5', secContainer: '#2B4A33', onSec: '#CCE7CE' },
  },
  rose: {
    name: 'Emerald',
    pop: '#5EEAB0',
    onPop: '#00332B',
    light: { primary: '#00403A', container: '#00574F', onContainer: '#9EF2E4', secondary: '#4A635F', secContainer: '#CCE8E2', onSec: '#05201C' },
    dark: { primary: '#82D5C8', onPrimary: '#003731', hero: '#005048', heroText: '#E6FBF7', onContainer: '#A0F2E4', secondary: '#B1CCC6', secContainer: '#334B47', onSec: '#CCE8E2' },
  },
  gold: {
    name: 'Gold',
    pop: '#FFC93C',
    onPop: '#3D2E00',
    light: { primary: '#4A3800', container: '#634C00', onContainer: '#FFE08A', secondary: '#6A5D3F', secContainer: '#F3E1BB', onSec: '#231B04' },
    dark: { primary: '#EBC248', onPrimary: '#3D2E00', hero: '#5A4500', heroText: '#FFF5D6', onContainer: '#FFE08A', secondary: '#D6C5A0', secContainer: '#51462A', onSec: '#F3E1BB' },
  },
  ocean: {
    name: 'Sky',
    pop: '#7CC8FF',
    onPop: '#0B2A47',
    light: { primary: '#0B3558', container: '#154A78', onContainer: '#B8DCFF', secondary: '#4F6072', secContainer: '#D2E4F7', onSec: '#0B1D2D' },
    dark: { primary: '#9ECAFF', onPrimary: '#003258', hero: '#1B4C7A', heroText: '#E6F1FC', onContainer: '#D1E4FF', secondary: '#B7C8DB', secContainer: '#2A3E52', onSec: '#D2E4F7' },
  },
  grape: {
    name: 'Violet',
    pop: '#C9A7FF',
    onPop: '#2A1257',
    light: { primary: '#3B1F6B', container: '#523485', onContainer: '#E3D3FF', secondary: '#625B71', secContainer: '#E8DEF8', onSec: '#1D192B' },
    dark: { primary: '#D0BCFF', onPrimary: '#381E72', hero: '#4F378B', heroText: '#F3EDFF', onContainer: '#EADDFF', secondary: '#CCC2DC', secContainer: '#4A4458', onSec: '#E8DEF8' },
  },
  sunset: {
    name: 'Coral',
    pop: '#FF9E7A',
    onPop: '#4A1600',
    light: { primary: '#6B2200', container: '#8C3412', onContainer: '#FFDBCC', secondary: '#77574A', secContainer: '#FFDBCF', onSec: '#2C160D' },
    dark: { primary: '#FFB59A', onPrimary: '#5A1B00', hero: '#7F2C0B', heroText: '#FFEDE6', onContainer: '#FFDBCF', secondary: '#E7BDB0', secContainer: '#5D4036', onSec: '#FFDBCF' },
  },
};

export const ACCENT_KEYS: readonly AccentKey[] = ['forest', 'rose', 'gold', 'ocean', 'grape', 'sunset'];
export const PALETTE_MODES: readonly PaletteMode[] = ['light', 'dark', 'amoled'];

function build(mode: PaletteMode, accent: AccentKey): Colors {
  const a = accents[accent];
  const base = palette[mode];
  const chart = [...base.chart] as unknown as [string, string, string, string, string, string];
  if (mode === 'light') {
    const t = a.light;
    chart[0] = t.primary;
    chart[3] = t.secondary;
    return {
      ...base,
      primary: t.primary,
      heroBg: t.primary,
      primaryContainer: t.container,
      onPrimaryContainer: t.onContainer,
      secondary: t.secondary,
      secondaryContainer: t.secContainer,
      onSecondaryContainer: t.onSec,
      accentPop: a.pop,
      onAccentPop: a.onPop,
      navBg: t.primary,
      onNavBg: t.onContainer,
      chart,
    };
  }
  const t = a.dark;
  chart[0] = t.primary;
  chart[3] = t.secondary;
  return {
    ...base,
    primary: t.primary,
    onPrimary: t.onPrimary,
    heroBg: t.hero,
    heroText: t.heroText,
    primaryContainer: t.hero,
    onPrimaryContainer: t.onContainer,
    secondary: t.secondary,
    secondaryContainer: t.secContainer,
    onSecondaryContainer: t.onSec,
    accentPop: a.pop,
    onAccentPop: a.onPop,
    navBg: mode === 'amoled' ? base.navBg : t.hero,
    onNavBg: t.onContainer,
    chart,
  };
}

/** Every mode × accent, built once so `useColors()` returns stable objects. */
export const themes: Record<PaletteMode, Record<AccentKey, Colors>> = Object.fromEntries(
  PALETTE_MODES.map((m) => [m, Object.fromEntries(ACCENT_KEYS.map((k) => [k, build(m, k)]))]),
) as Record<PaletteMode, Record<AccentKey, Colors>>;

export function buildColors(mode: PaletteMode, accent: AccentKey = 'forest'): Colors {
  return themes[mode][accent] ?? themes[mode].forest;
}

/** WCAG relative luminance of a #RRGGBB colour. */
export function luminance(hex: string): number {
  const n = parseInt(hex.replace('#', ''), 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
}

/** WCAG contrast ratio between two #RRGGBB colours (1..21). */
export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

export const radius = { sm: 8, md: 12, lg: 16, xl: 24, pill: 999 } as const;
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;
export const font = {
  mono: 'monospace',
} as const;
