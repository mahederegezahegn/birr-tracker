import type { Santim } from './types';

const whole = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });
const cents = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const etb = (birr: number): Santim => Math.round(birr * 100);

/** "ETB 1,240" (or "ETB 1,240.50" when there are santim, or always with `precise`). */
export function formatEtb(amount: Santim, opts: { precise?: boolean; sign?: '+' | '-' | null; hidden?: boolean } = {}) {
  if (opts.hidden) return 'ETB •••••';
  const abs = Math.abs(amount) / 100;
  const hasCents = Math.abs(amount) % 100 !== 0;
  const body = opts.precise || hasCents ? cents.format(abs) : whole.format(abs);
  const sign = opts.sign ?? '';
  return `${sign}ETB ${body}`;
}

/** "18.4k" for chart centers and tight spaces. */
export function formatCompact(amount: Santim) {
  const birr = Math.abs(amount) / 100;
  if (birr >= 1_000_000) return `${(birr / 1_000_000).toFixed(1)}M`;
  if (birr >= 1_000) return `${(birr / 1_000).toFixed(1)}k`;
  return whole.format(birr);
}

/** Parses user input like "1,250.50" into santim; returns null when invalid. */
export function parseEtbInput(text: string): Santim | null {
  const cleaned = text.replace(/[,\s]/g, '');
  if (!/^\d+(\.\d{0,2})?$/.test(cleaned)) return null;
  const value = Math.round(parseFloat(cleaned) * 100);
  return value > 0 ? value : null;
}
