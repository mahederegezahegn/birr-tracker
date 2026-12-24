/**
 * SVG artwork for the widgets, as plain strings: drawn natively by SvgWidget (AndroidSVG) on the
 * home screen and by react-native-svg's SvgXml in the web gallery. Home-screen widgets are still
 * pictures, so the "3D" here is shading only: gradients, highlights, extruded faces and shadows.
 * Keep to SVG 1.1 basics (no filters, no CSS) so AndroidSVG renders it the same.
 */
const r1 = (v: number) => Math.round(v * 10) / 10;

/** Short stable hash, so gradient ids differ between drawings that share one web page. */
function hash(s: string) {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}

/**
 * Wraps a drawing. Write gradient ids as `#id` / `id="id"` with the `§` prefix (e.g. `§arc`):
 * they get a per-drawing prefix, because on web all SVGs share one document and ids would clash.
 */
function svg(width: number, height: number, body: string) {
  const prefix = `w${hash(`${width}x${height}${body}`)}`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${r1(width)}" height="${r1(height)}" viewBox="0 0 ${r1(width)} ${r1(height)}">${body.replace(/§/g, prefix)}</svg>`;
}

/**
 * Progress ring with a glossy tube look: dark recessed track, gradient arc, a thin highlight on
 * the arc and a sphere-shaded knob at its end. `ratio` 0..1 is the lit part, clockwise from 12.
 */
export function ringSvg({ size, ratio, accent, accentDeep, track }: { size: number; ratio: number; accent: string; accentDeep: string; track: string }) {
  const stroke = Math.max(6, size * 0.12);
  const c = size / 2;
  const r = c - stroke / 2 - 1;
  const len = 2 * Math.PI * r;
  const lit = Math.max(0, Math.min(1, ratio));
  const angle = -Math.PI / 2 + lit * 2 * Math.PI;
  const kx = c + r * Math.cos(angle);
  const ky = c + r * Math.sin(angle);
  const arc =
    lit <= 0
      ? ''
      : `<circle cx="${r1(c)}" cy="${r1(c)}" r="${r1(r)}" fill="none" stroke="url(#§arc)" stroke-width="${r1(stroke)}" stroke-linecap="round" stroke-dasharray="${r1(len * lit)} ${r1(len)}" transform="rotate(-90 ${r1(c)} ${r1(c)})"/>` +
        `<circle cx="${r1(c)}" cy="${r1(c)}" r="${r1(r - stroke * 0.22)}" fill="none" stroke="#FFFFFF" stroke-opacity="0.35" stroke-width="${r1(stroke * 0.16)}" stroke-linecap="round" stroke-dasharray="${r1((len - stroke * 1.4) * lit)} ${r1(len)}" transform="rotate(-90 ${r1(c)} ${r1(c)})"/>` +
        `<circle cx="${r1(kx)}" cy="${r1(ky)}" r="${r1(stroke * 0.62)}" fill="url(#§knob)"/>`;
  return svg(
    size,
    size,
    `<defs>` +
      `<linearGradient id="§arc" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${accent}"/><stop offset="1" stop-color="${accentDeep}"/></linearGradient>` +
      `<radialGradient id="§knob" cx="0.35" cy="0.35" r="0.75"><stop offset="0" stop-color="#FFFFFF"/><stop offset="0.35" stop-color="${accent}"/><stop offset="1" stop-color="${accentDeep}"/></radialGradient>` +
      `<radialGradient id="§well" cx="0.5" cy="0.5" r="0.5"><stop offset="0.7" stop-color="#000000" stop-opacity="0"/><stop offset="1" stop-color="#000000" stop-opacity="0.18"/></radialGradient>` +
      `</defs>` +
      `<circle cx="${r1(c)}" cy="${r1(c)}" r="${r1(r)}" fill="none" stroke="${track}" stroke-width="${r1(stroke)}"/>` +
      `<circle cx="${r1(c)}" cy="${r1(c + stroke * 0.08)}" r="${r1(r - stroke / 2)}" fill="url(#§well)"/>` +
      arc,
  );
}

/** Slim glossy bar: recessed track, gradient fill with a light top edge. */
export function barSvg({ width, height, ratio, accent, accentDeep, track }: { width: number; height: number; ratio: number; accent: string; accentDeep: string; track: string }) {
  const h = height;
  const fill = ratio > 0 ? Math.max(h, width * Math.min(1, ratio)) : 0;
  return svg(
    width,
    h,
    `<defs><linearGradient id="§g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${accent}"/><stop offset="1" stop-color="${accentDeep}"/></linearGradient></defs>` +
      `<rect x="0" y="0" width="${r1(width)}" height="${r1(h)}" rx="${r1(h / 2)}" fill="${track}"/>` +
      (fill > 0
        ? `<rect x="0" y="0" width="${r1(fill)}" height="${r1(h)}" rx="${r1(h / 2)}" fill="url(#§g)"/>` +
          `<rect x="${r1(h / 2)}" y="${r1(h * 0.18)}" width="${r1(Math.max(0, fill - h))}" height="${r1(Math.max(1, h * 0.22))}" rx="${r1(h * 0.11)}" fill="#FFFFFF" fill-opacity="0.35"/>`
        : ''),
  );
}

/**
 * A stack of shaded coins (cylinders seen from slightly above). `coins` of `max` stand; the spent
 * ones are faint dashed outlines, so the stack visibly shrinks as today's goal is used.
 */
export function coinStackSvg({ width, height, coins, max, coin, coinDeep, ghost }: { width: number; height: number; coins: number; max: number; coin: string; coinDeep: string; ghost: string }) {
  const rx = Math.min(width * 0.42, height * 0.36);
  const ry = rx * 0.36;
  const thick = Math.max(3, (height - ry * 2 - 6) / (max + 0.6));
  const cx = width / 2;
  const baseY = height - ry - 4;
  let body =
    `<defs>` +
    `<linearGradient id="§side" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${coinDeep}"/><stop offset="0.3" stop-color="${coin}"/><stop offset="0.55" stop-color="#FFF6D5"/><stop offset="0.75" stop-color="${coin}"/><stop offset="1" stop-color="${coinDeep}"/></linearGradient>` +
    `<radialGradient id="§face" cx="0.4" cy="0.35" r="0.8"><stop offset="0" stop-color="#FFF6D5"/><stop offset="0.45" stop-color="${coin}"/><stop offset="1" stop-color="${coinDeep}"/></radialGradient>` +
    `<radialGradient id="§shadow" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stop-color="#000000" stop-opacity="0.35"/><stop offset="1" stop-color="#000000" stop-opacity="0"/></radialGradient>` +
    `</defs>` +
    `<ellipse cx="${r1(cx + rx * 0.12)}" cy="${r1(baseY + ry * 0.7)}" rx="${r1(rx * 1.25)}" ry="${r1(ry * 1.1)}" fill="url(#§shadow)"/>`;
  for (let i = 0; i < max; i++) {
    const y = baseY - i * thick; // bottom of this coin
    const top = y - thick;
    if (i < coins) {
      // Every coin nudged a little sideways for a hand-stacked look.
      const dx = ((i * 37) % 7) - 3;
      const x = cx + dx * (rx / 40);
      body +=
        `<path d="M${r1(x - rx)} ${r1(top)} L${r1(x - rx)} ${r1(y)} A${r1(rx)} ${r1(ry)} 0 0 0 ${r1(x + rx)} ${r1(y)} L${r1(x + rx)} ${r1(top)} Z" fill="url(#§side)"/>` +
        `<ellipse cx="${r1(x)}" cy="${r1(top)}" rx="${r1(rx)}" ry="${r1(ry)}" fill="url(#§face)" stroke="${coinDeep}" stroke-width="0.8"/>` +
        (i === coins - 1
          ? `<ellipse cx="${r1(x)}" cy="${r1(top)}" rx="${r1(rx * 0.68)}" ry="${r1(ry * 0.68)}" fill="none" stroke="${coinDeep}" stroke-opacity="0.55" stroke-width="1.2"/>` +
            `<ellipse cx="${r1(x - rx * 0.25)}" cy="${r1(top - ry * 0.3)}" rx="${r1(rx * 0.28)}" ry="${r1(ry * 0.22)}" fill="#FFFFFF" fill-opacity="0.55"/>`
          : '');
    } else {
      body += `<ellipse cx="${r1(cx)}" cy="${r1(top)}" rx="${r1(rx)}" ry="${r1(ry)}" fill="none" stroke="${ghost}" stroke-opacity="0.55" stroke-width="1" stroke-dasharray="3 3"/>`;
    }
  }
  // Sparkles while plenty is left.
  if (coins >= max * 0.6) {
    const star = (x: number, y: number, s: number) =>
      `<path d="M${r1(x)} ${r1(y - s)} Q${r1(x)} ${r1(y)} ${r1(x + s)} ${r1(y)} Q${r1(x)} ${r1(y)} ${r1(x)} ${r1(y + s)} Q${r1(x)} ${r1(y)} ${r1(x - s)} ${r1(y)} Q${r1(x)} ${r1(y)} ${r1(x)} ${r1(y - s)} Z" fill="#FFFFFF" fill-opacity="0.9"/>`;
    const topY = baseY - coins * thick - ry;
    body += star(cx + rx * 0.95, Math.max(6, topY + 4), Math.max(3, rx * 0.14)) + star(cx - rx * 1.0, Math.max(10, topY + thick * 2.5), Math.max(2, rx * 0.09));
  }
  return svg(width, height, body);
}

/**
 * Seven extruded bars (front, lit top face, shaded side face) with a dashed goal line.
 * Bars are lime / `accent` at or under the goal, amber when near it (80 %+), red when over; past days dimmer.
 */
export function weekSvg({
  width,
  height,
  bars,
  goal,
  accent,
  accentDeep,
  alert,
  track,
  line,
}: {
  width: number;
  height: number;
  bars: { ratio: number; level: 'ok' | 'near' | 'over'; today: boolean }[];
  goal: number | null;
  accent: string;
  accentDeep: string;
  alert: string;
  track: string;
  line: string;
}) {
  const n = Math.max(1, bars.length);
  const slot = width / n;
  const depth = Math.min(6, slot * 0.18);
  const bw = Math.max(4, slot * 0.5);
  const top = depth + 2;
  const usable = height - top - 1;
  let body =
    `<defs>` +
    `<linearGradient id="§front" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${accent}"/><stop offset="1" stop-color="${accentDeep}"/></linearGradient>` +
    `<linearGradient id="§hot" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${alert}"/><stop offset="1" stop-color="#8E1B1B"/></linearGradient>` +
    `<linearGradient id="§warm" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FBBF24"/><stop offset="1" stop-color="#B45309"/></linearGradient>` +
    `</defs>`;
  bars.forEach((b, i) => {
    const x = i * slot + (slot - bw - depth) / 2;
    const h = Math.max(2, usable * b.ratio);
    const y = height - 1 - h;
    const fill = b.level === 'over' ? 'url(#§hot)' : b.level === 'near' ? 'url(#§warm)' : 'url(#§front)';
    const side = b.level === 'over' ? '#6E1212' : b.level === 'near' ? '#7C3A06' : accentDeep;
    const op = b.today ? 1 : 0.78;
    // track ghost
    body += `<rect x="${r1(x)}" y="${r1(top)}" width="${r1(bw)}" height="${r1(usable)}" rx="2" fill="${track}" fill-opacity="0.45"/>`;
    body +=
      `<g opacity="${op}">` +
      `<path d="M${r1(x + bw)} ${r1(y)} L${r1(x + bw + depth)} ${r1(y - depth)} L${r1(x + bw + depth)} ${r1(height - 1 - depth)} L${r1(x + bw)} ${r1(height - 1)} Z" fill="${side}"/>` +
      `<path d="M${r1(x)} ${r1(y)} L${r1(x + depth)} ${r1(y - depth)} L${r1(x + bw + depth)} ${r1(y - depth)} L${r1(x + bw)} ${r1(y)} Z" fill="#FFFFFF" fill-opacity="0.45"/>` +
      `<rect x="${r1(x)}" y="${r1(y)}" width="${r1(bw)}" height="${r1(h)}" fill="${fill}"/>` +
      `<rect x="${r1(x + bw * 0.15)}" y="${r1(y + 1)}" width="${r1(Math.max(1, bw * 0.14))}" height="${r1(Math.max(0, h - 2))}" fill="#FFFFFF" fill-opacity="0.25"/>` +
      `</g>`;
  });
  if (goal != null) {
    const gy = height - 1 - usable * goal;
    body += `<line x1="0" y1="${r1(gy)}" x2="${r1(width)}" y2="${r1(gy)}" stroke="${line}" stroke-width="1.4" stroke-dasharray="4 3" stroke-opacity="0.85"/>`;
  }
  return svg(width, height, body);
}

/** Small line icons for the action buttons. */
export function iconSvg(kind: 'add' | 'refresh' | 'bolt', color: string, size: number) {
  const s = size;
  const w = r1(Math.max(1.6, s * 0.12));
  switch (kind) {
    case 'add':
      return svg(s, s, `<path d="M${r1(s / 2)} ${r1(s * 0.2)} V${r1(s * 0.8)} M${r1(s * 0.2)} ${r1(s / 2)} H${r1(s * 0.8)}" stroke="${color}" stroke-width="${w}" stroke-linecap="round" fill="none"/>`);
    case 'refresh': {
      // A 300° clockwise arc from the right (-30°) round to the top, arrowhead at the top pointing on.
      const c = s / 2;
      const r = s * 0.3;
      const start = -Math.PI / 6;
      const sx = c + r * Math.cos(start);
      const sy = c + r * Math.sin(start);
      const ex = c;
      const ey = c - r;
      const a = s * 0.13;
      return svg(
        s,
        s,
        `<path d="M${r1(sx)} ${r1(sy)} A${r1(r)} ${r1(r)} 0 1 1 ${r1(ex)} ${r1(ey)}" stroke="${color}" stroke-width="${w}" stroke-linecap="round" fill="none"/>` +
          `<path d="M${r1(ex - a * 0.6)} ${r1(ey - a)} L${r1(ex + a * 0.5)} ${r1(ey)} L${r1(ex - a * 0.6)} ${r1(ey + a)}" stroke="${color}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`,
      );
    }
    case 'bolt':
      return svg(s, s, `<path d="M${r1(s * 0.58)} ${r1(s * 0.08)} L${r1(s * 0.22)} ${r1(s * 0.56)} H${r1(s * 0.48)} L${r1(s * 0.4)} ${r1(s * 0.92)} L${r1(s * 0.8)} ${r1(s * 0.42)} H${r1(s * 0.52)} Z" fill="${color}"/>`);
  }
}

/** Full-size gradient rectangle (web gallery backdrop for FlexWidget's backgroundGradient). */
export function gradientRectSvg(from: string, to: string, orientation: string) {
  const dirs: Record<string, [number, number, number, number]> = {
    TOP_BOTTOM: [0, 0, 0, 1],
    BOTTOM_TOP: [0, 1, 0, 0],
    LEFT_RIGHT: [0, 0, 1, 0],
    RIGHT_LEFT: [1, 0, 0, 0],
    TL_BR: [0, 0, 1, 1],
    BR_TL: [1, 1, 0, 0],
    TR_BL: [1, 0, 0, 1],
    BL_TR: [0, 1, 1, 0],
  };
  const [x1, y1, x2, y2] = dirs[orientation] ?? dirs.TL_BR;
  const id = `bg${hash(`${from}${to}${orientation}`)}`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none"><defs><linearGradient id="${id}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"><stop offset="0" stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient></defs><rect width="100" height="100" fill="url(#${id})"/></svg>`;
}
