/**
 * Colours of the home-screen widgets, shared by the native widgets and the in-app gallery.
 * The palette follows budgetLevel(): forest green + lime while on track, amber, then red.
 * Dark = deep tinted tile (the Stitch look); light = soft tinted tile. Text keeps >= 4.5:1.
 */
import type { BudgetLevel } from './model';

type Hex = `#${string}`;

export type WidgetPalette = {
  /** Tile gradient, top-left → bottom-right. */
  bg: Hex;
  bg2: Hex;
  text: Hex;
  muted: Hex;
  track: Hex;
  chip: Hex;
  /** Ring / bar / coin colour and its shaded side. */
  accent: Hex;
  accentDeep: Hex;
  /** Text on top of `accent`. */
  accentText: Hex;
  /** "Over today" headline (today over while the month may still be fine). */
  alert: Hex;
  credit: Hex;
  /** Coin face and shade. */
  coin: Hex;
  coinDeep: Hex;
};

type Level = Exclude<BudgetLevel, 'none'>;

const DARK: Record<Level, WidgetPalette> = {
  ok: { bg: '#0E4D2A', bg2: '#002A14', text: '#F1F8EE', muted: '#B5D3BE', track: '#1F5C38', chip: '#13512E', accent: '#A3E635', accentDeep: '#5B8A12', accentText: '#0B2A00', alert: '#FFB4AB', credit: '#A6F2B9', coin: '#F5C542', coinDeep: '#A8740B' },
  near: { bg: '#4A3300', bg2: '#271A00', text: '#FFF8E6', muted: '#EBD5A6', track: '#5E4512', chip: '#553C08', accent: '#FBBF24', accentDeep: '#B7791F', accentText: '#2A1A00', alert: '#FFB4AB', credit: '#A6F2B9', coin: '#FBBF24', coinDeep: '#9A5B08' },
  over: { bg: '#5C1616', bg2: '#300707', text: '#FFF1EF', muted: '#F2C4BE', track: '#702828', chip: '#661D1D', accent: '#FF8A80', accentDeep: '#C0392B', accentText: '#3A0606', alert: '#FFDAD6', credit: '#A6F2B9', coin: '#F0A07A', coinDeep: '#9C4422' },
};

const LIGHT: Record<Level, WidgetPalette> = {
  ok: { bg: '#F3FBEF', bg2: '#D9F1DF', text: '#0F1F14', muted: '#3E5547', track: '#C9E2CE', chip: '#E0F1E3', accent: '#1E7A3E', accentDeep: '#0B4524', accentText: '#FFFFFF', alert: '#BA1A1A', credit: '#1E7A3E', coin: '#E9B31C', coinDeep: '#8A5E00' },
  near: { bg: '#FFF8EA', bg2: '#FCE6BB', text: '#2A1A00', muted: '#664A16', track: '#F0D8A6', chip: '#FAEAC6', accent: '#B45309', accentDeep: '#6F3205', accentText: '#FFFFFF', alert: '#BA1A1A', credit: '#1E7A3E', coin: '#F2A516', coinDeep: '#8A4B00' },
  over: { bg: '#FFF1EF', bg2: '#FBD6D0', text: '#2B0A08', muted: '#743630', track: '#EFC4BD', chip: '#FADFDA', accent: '#BA1A1A', accentDeep: '#6E0C0C', accentText: '#FFFFFF', alert: '#BA1A1A', credit: '#1E7A3E', coin: '#E08A5C', coinDeep: '#8A3A16' },
};

export function widgetPalette(dark: boolean, level: BudgetLevel): WidgetPalette {
  const set = dark ? DARK : LIGHT;
  return set[level === 'none' ? 'ok' : level];
}

/** Swatch per level for legends (the dark tile's accent). */
export const LEVEL_SWATCH: Record<Level, Hex> = { ok: DARK.ok.accent, near: DARK.near.accent, over: DARK.over.accent };
