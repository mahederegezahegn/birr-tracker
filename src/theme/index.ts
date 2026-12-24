import { useColorScheme } from 'react-native';

import { useApp } from '@/data/store';

import { buildColors, type Colors, type PaletteMode, type ThemeMode } from './colors';

export * from './colors';

/** Which palette is showing: light, dark, or true-black AMOLED. */
export function usePaletteMode(): PaletteMode {
  const system = useColorScheme();
  const pref = useApp((s) => s.settings.theme);
  if (pref === 'system') return system === 'dark' ? 'dark' : 'light';
  return pref;
}

/** Light or dark, for the status bar and navigation theme (AMOLED counts as dark). */
export function useThemeMode(): ThemeMode {
  return usePaletteMode() === 'light' ? 'light' : 'dark';
}

export function useIsAmoled(): boolean {
  return usePaletteMode() === 'amoled';
}

export function useColors(): Colors {
  const mode = usePaletteMode();
  const accent = useApp((s) => s.settings.accent);
  return buildColors(mode, accent ?? 'forest');
}
