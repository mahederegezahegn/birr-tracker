'use no memo';
/**
 * The extra home-screen widget styles (each its own entry in the launcher's widget picker):
 *   DailyRing     — glossy progress ring, ETB left today in the centre
 *   CompactBudget — left today + slim bar, fits one row
 *   CoinStack     — shaded coin stack that shrinks as today's goal is spent
 * Same rules as DailyBudgetWidget: widget primitives only, still pictures, colour from budgetLevel().
 */
import { COIN_MAX, widgetModel } from './model';
import { ActionButton, Bar, headlineColor, PAD, Shell, StatusChip } from './parts';
import { FlexWidget, OverlapWidget, SvgWidget, TextWidget } from './primitives';
import type { WidgetSnapshot } from './snapshot';
import { coinStackSvg, iconSvg, ringSvg } from './svg';
import { widgetPalette } from './theme';

type Props = { snap: WidgetSnapshot; width: number; height: number; dark: boolean };

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

export function RingWidget({ snap, width, height, dark }: Props) {
  const m = widgetModel(snap, width, height);
  const p = widgetPalette(dark, m.level);
  const showStatus = height >= 170 && width >= 140;
  const ring = Math.round(clamp(Math.min(width - PAD * 2, height - PAD * 2 - (showStatus ? 30 : 0)), 56, 320));
  const over = m.tone === 'over';
  const svg = ringSvg({ size: ring, ratio: over ? 1 : m.leftRatio, accent: over ? p.alert : p.accent, accentDeep: over ? '#8E1B1B' : p.accentDeep, track: p.track });
  const btn = clamp(Math.round(Math.min(width, height) * 0.16), 20, 28);

  return (
    <Shell p={p} m={m} center pad={8}>
      <OverlapWidget style={{ width: 'match_parent', height: 'match_parent' }}>
        <FlexWidget style={{ width: 'match_parent', height: 'match_parent', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', flexGap: 6 }}>
          <OverlapWidget style={{ width: ring, height: ring }} clickAction="OPEN_APP" accessibilityLabel={`${m.label}: ${m.headline}`}>
            <SvgWidget svg={svg} style={{ width: ring, height: ring }} />
            <FlexWidget style={{ width: ring, height: ring, flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
              <TextWidget text={m.short} style={{ fontSize: clamp(Math.round(ring * 0.2), 13, 40), color: headlineColor(p, m), fontWeight: 'bold', adjustsFontSizeToFit: true }} maxLines={1} />
              <TextWidget text={m.unit} style={{ fontSize: clamp(Math.round(ring * 0.085), 9, 15), color: p.muted, fontWeight: '600' }} maxLines={1} />
            </FlexWidget>
          </OverlapWidget>
          {showStatus ? <StatusChip p={p} m={m} /> : null}
        </FlexWidget>
        <FlexWidget style={{ width: 'match_parent', height: 'match_parent', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
          {width >= 150 ? <ActionButton kind="refresh" p={p} m={m} size={btn} /> : <FlexWidget style={{ width: 1, height: 1 }} />}
          <ActionButton kind="add" p={p} m={m} size={btn} />
        </FlexWidget>
      </OverlapWidget>
    </Shell>
  );
}

export function CompactWidget({ snap, width, height, dark }: Props) {
  const m = widgetModel(snap, width, height);
  const p = widgetPalette(dark, m.level);
  const roomy = height >= 90;
  const bolt = roomy ? 26 : 22;
  const btn = roomy ? 28 : clamp(height - 20, 20, 26);
  const textW = Math.max(60, width - PAD * 2 - bolt - btn - 20);
  const ratio = m.ratio ?? 0;

  return (
    <Shell p={p} m={m} pad={roomy ? PAD : 8}>
      <FlexWidget style={{ width: 'match_parent', height: 'match_parent', flexDirection: 'row', alignItems: 'center', flexGap: 10, paddingHorizontal: roomy ? 0 : 4 }}>
        <FlexWidget style={{ width: bolt, height: bolt, borderRadius: bolt / 2, backgroundColor: p.chip, alignItems: 'center', justifyContent: 'center' }}>
          <SvgWidget svg={iconSvg('bolt', p.accent, Math.round(bolt * 0.62))} style={{ width: Math.round(bolt * 0.62), height: Math.round(bolt * 0.62) }} />
        </FlexWidget>
        <FlexWidget style={{ flex: 1, flexDirection: 'column', flexGap: roomy ? 5 : 3 }} clickAction="OPEN_APP" accessibilityLabel={`${m.label}: ${m.headline}`}>
          <FlexWidget style={{ flexDirection: 'row', alignItems: 'center', flexGap: 6 }}>
            <TextWidget text={m.headline} style={{ fontSize: roomy ? 22 : 16, color: headlineColor(p, m), fontWeight: 'bold' }} maxLines={1} truncate="END" />
            <TextWidget text={m.label.toLowerCase()} style={{ fontSize: roomy ? 12 : 11, color: m.tone === 'over' ? p.alert : p.muted, fontWeight: '600' }} maxLines={1} truncate="END" />
          </FlexWidget>
          <Bar p={p} width={textW} ratio={ratio} height={roomy ? 8 : 5} />
          {roomy ? <TextWidget text={m.goalSpentLine ?? m.hint ?? m.status} style={{ fontSize: 11, color: p.muted }} maxLines={1} truncate="END" /> : null}
        </FlexWidget>
        <ActionButton kind="add" p={p} m={m} size={btn} />
      </FlexWidget>
    </Shell>
  );
}

export function CoinsWidget({ snap, width, height, dark }: Props) {
  const m = widgetModel(snap, width, height);
  const p = widgetPalette(dark, m.level);
  const side = width >= 220; // coins left, words right
  const header = 26;
  const footer = side ? 0 : 38;
  const artW = Math.round(side ? Math.min(width * 0.45, height - PAD * 2) : width - PAD * 2);
  const artH = Math.round(Math.max(40, height - PAD * 2 - header - footer - 4));
  const art = coinStackSvg({ width: Math.max(40, artW), height: artH, coins: m.coins, max: COIN_MAX, coin: p.coin, coinDeep: p.coinDeep, ghost: p.muted });

  const words = (
    <FlexWidget style={{ flexDirection: 'column', alignItems: side ? 'flex-start' : 'center', flexGap: 1 }} clickAction="OPEN_APP" accessibilityLabel={`${m.label}: ${m.headline}`}>
      <TextWidget text={m.short} style={{ fontSize: side ? 26 : 20, color: headlineColor(p, m), fontWeight: 'bold', adjustsFontSizeToFit: true }} maxLines={1} />
      <TextWidget text={m.unit} style={{ fontSize: 11, color: p.muted, fontWeight: '600' }} maxLines={1} />
    </FlexWidget>
  );

  return (
    <Shell p={p} m={m}>
      <FlexWidget style={{ width: 'match_parent', height: header, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexGap: 6 }}>
        <FlexWidget style={{ flex: 1 }}>
          <TextWidget text={m.label} style={{ fontSize: 12, color: m.tone === 'over' ? p.alert : p.muted, fontWeight: '600' }} maxLines={1} truncate="END" />
        </FlexWidget>
        <ActionButton kind="add" p={p} m={m} size={24} />
      </FlexWidget>
      {side ? (
        <FlexWidget style={{ width: 'match_parent', flex: 1, flexDirection: 'row', alignItems: 'center', flexGap: 12 }}>
          <SvgWidget svg={art} style={{ width: Math.max(40, artW), height: artH }} />
          <FlexWidget style={{ flex: 1, flexDirection: 'column', flexGap: 8 }}>
            {words}
            <StatusChip p={p} m={m} />
          </FlexWidget>
        </FlexWidget>
      ) : (
        <FlexWidget style={{ width: 'match_parent', flex: 1, flexDirection: 'column', alignItems: 'center', justifyContent: 'flex-end', flexGap: 2 }}>
          <SvgWidget svg={art} style={{ width: Math.max(40, artW), height: artH }} />
          {words}
        </FlexWidget>
      )}
    </Shell>
  );
}
