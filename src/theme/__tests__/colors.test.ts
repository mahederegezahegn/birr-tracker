import { ACCENT_KEYS, PALETTE_MODES, brand, buildColors, contrast, palette, themes } from '../colors';

const HEX = /^#[0-9A-F]{6}$/i;

describe('theme palettes', () => {
  const keys = Object.keys(palette.light).sort();

  it.each(PALETTE_MODES.flatMap((m) => ACCENT_KEYS.map((a) => [m, a] as const)))('%s / %s has the full Colors shape', (mode, accent) => {
    const c = themes[mode][accent];
    expect(Object.keys(c).sort()).toEqual(keys);
    expect(c.chart).toHaveLength(6);
    for (const [k, v] of Object.entries(c)) {
      if (k === 'scrim') continue;
      if (k === 'chart') (v as readonly string[]).forEach((x) => expect(x).toMatch(HEX));
      else expect(v).toMatch(HEX);
    }
  });

  it('keeps the original forest themes unchanged', () => {
    expect(buildColors('light', 'forest').primary).toBe('#00381B');
    expect(buildColors('light', 'forest').onPrimaryContainer).toBe('#A6F2B9');
    expect(buildColors('dark', 'forest').primary).toBe('#8DD5A0');
    expect(buildColors('dark', 'forest').heroBg).toBe('#1C5C34');
  });

  it('AMOLED uses true black surfaces', () => {
    for (const a of ACCENT_KEYS) {
      expect(themes.amoled[a].background).toBe('#000000');
      expect(themes.amoled[a].surface).toBe('#000000');
    }
  });

  it('falls back to forest for an unknown accent', () => {
    expect(buildColors('light', 'nope' as never)).toBe(themes.light.forest);
  });

  it('brand logo colours stay fixed', () => {
    expect(brand).toEqual({ deep: '#00381B', mint: '#A6F2B9' });
  });

  // WCAG AA: 4.5:1 for text.
  const pairs: [string, string][] = [
    ['heroText', 'heroBg'],
    ['onPrimary', 'primary'],
    ['onPrimaryContainer', 'primaryContainer'],
    ['onSecondaryContainer', 'secondaryContainer'],
    ['onAccentPop', 'accentPop'],
    ['onNavBg', 'navBg'],
    ['text', 'background'],
    ['text', 'surfaceBright'],
    ['textMuted', 'background'],
    ['primary', 'background'],
    ['primary', 'surfaceBright'],
  ];
  it.each(PALETTE_MODES.flatMap((m) => ACCENT_KEYS.flatMap((a) => pairs.map(([f, b]) => [m, a, f, b] as const))))(
    '%s / %s: %s on %s meets AA',
    (mode, accent, fg, bg) => {
      const c = themes[mode][accent] as unknown as Record<string, string>;
      expect(contrast(c[fg], c[bg])).toBeGreaterThanOrEqual(4.5);
    },
  );
});
