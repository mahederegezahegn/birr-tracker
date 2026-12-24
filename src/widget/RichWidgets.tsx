'use no memo';
/**
 * The information-rich widget styles (from the Stitch "v3" designs), each its own launcher entry:
 *   Overview          — left today, spent of today's goal, % ring, 2 balances + streak, latest SMS, + Cash
 *   CategoryBreakdown — today's spending, segmented category bar, top 4 categories, spend per source
 *   WeeklyPace        — true-black AMOLED tile: daily left, streak, 7 extruded bars (lime/amber/red), tiles
 *   SmsFeed           — light frosted card: green header with left today + Cash, 3 recent bank SMS rows
 * Same rules as the other widgets: primitives only, still pictures, no monthly amounts, privacy masks.
 */
import { detailModel } from './detail';
import { widgetModel } from './model';
import { ActionButton, CashButton, headlineColor, PAD, Shell, StatusChip } from './parts';
import { FlexWidget, OverlapWidget, SvgWidget, TextWidget } from './primitives';
import type { WidgetSnapshot } from './snapshot';
import { ringSvg, weekSvg } from './svg';
import { widgetPalette, type WidgetPalette } from './theme';

type Props = { snap: WidgetSnapshot; width: number; height: number; dark: boolean };
type Hex = `#${string}`;

/** Small rounded tile with a label over a value. */
function Tile({ p, label, value, dot }: { p: WidgetPalette; label: string; value: string; dot?: string }) {
  return (
    <FlexWidget style={{ flex: 1, flexDirection: 'column', flexGap: 2, backgroundColor: p.chip, borderRadius: 12, paddingHorizontal: 8, paddingVertical: 6 }}>
      <FlexWidget style={{ flexDirection: 'row', alignItems: 'center', flexGap: 4 }}>
        {dot ? <FlexWidget style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: dot as Hex }} /> : null}
        <TextWidget text={label} style={{ fontSize: 10, color: p.muted, fontWeight: '600' }} maxLines={1} truncate="END" />
      </FlexWidget>
      <TextWidget text={value} style={{ fontSize: 12, color: p.text, fontWeight: 'bold' }} maxLines={1} truncate="END" />
    </FlexWidget>
  );
}

function Avatar({ initials, color, size = 22 }: { initials: string; color: string; size?: number }) {
  return (
    <FlexWidget style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: color as Hex, alignItems: 'center', justifyContent: 'center' }}>
      <TextWidget text={initials} style={{ fontSize: Math.round(size * 0.4), color: '#FFFFFF', fontWeight: 'bold' }} maxLines={1} />
    </FlexWidget>
  );
}

function Logo({ p, title }: { p: WidgetPalette; title: string }) {
  return (
    <FlexWidget style={{ flexDirection: 'row', alignItems: 'center', flexGap: 6 }}>
      <FlexWidget style={{ width: 20, height: 20, borderRadius: 10, backgroundColor: p.accent, alignItems: 'center', justifyContent: 'center' }}>
        <TextWidget text="ብ" style={{ fontSize: 11, color: p.accentText, fontWeight: 'bold' }} />
      </FlexWidget>
      <TextWidget text={title} style={{ fontSize: 12, color: p.text, fontWeight: 'bold' }} maxLines={1} />
    </FlexWidget>
  );
}

export function OverviewWidget({ snap, width, height, dark }: Props) {
  const m = widgetModel(snap, width, height);
  const x = detailModel(snap);
  const p = widgetPalette(dark, m.level);
  const ring = Math.round(Math.max(44, Math.min(64, height * 0.3)));
  const showTiles = height >= 170;
  const showFooter = height >= 140;

  return (
    <Shell p={p} m={m}>
      <FlexWidget style={{ width: 'match_parent', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Logo p={p} title={m.title} />
        <StatusChip p={p} m={m} />
      </FlexWidget>

      <FlexWidget style={{ width: 'match_parent', flexDirection: 'row', alignItems: 'center', flexGap: 10 }}>
        <FlexWidget style={{ flex: 1, flexDirection: 'column', flexGap: 1 }} clickAction="OPEN_APP" accessibilityLabel={`${x.leftLabel}: ${x.left}`}>
          <TextWidget text={m.label} style={{ fontSize: 11, color: m.tone === 'over' ? p.alert : p.muted, fontWeight: '600' }} maxLines={1} />
          <TextWidget text={x.left} style={{ fontSize: 24, color: headlineColor(p, m), fontWeight: 'bold', adjustsFontSizeToFit: true }} maxLines={1} />
          <TextWidget text={x.spentOf ?? m.hint ?? ''} style={{ fontSize: 11, color: p.muted }} maxLines={1} truncate="END" />
        </FlexWidget>
        {x.percent ? (
          <OverlapWidget style={{ width: ring, height: ring }}>
            <SvgWidget svg={ringSvg({ size: ring, ratio: x.percentRatio, accent: p.accent, accentDeep: p.accentDeep, track: p.track })} style={{ width: ring, height: ring }} />
            <FlexWidget style={{ width: ring, height: ring, alignItems: 'center', justifyContent: 'center' }}>
              <TextWidget text={x.percent} style={{ fontSize: Math.round(ring * 0.22), color: p.text, fontWeight: 'bold' }} maxLines={1} />
            </FlexWidget>
          </OverlapWidget>
        ) : null}
      </FlexWidget>

      {showTiles ? (
        <FlexWidget style={{ width: 'match_parent', flexDirection: 'row', flexGap: 6 }}>
          {x.accounts.map((a, i) => (
            <Tile key={i} p={p} label={a.label} value={a.amount} dot={a.color} />
          ))}
          <Tile p={p} label={x.streakLabel} value={x.streak} dot={p.accent} />
        </FlexWidget>
      ) : null}

      {showFooter ? (
        <FlexWidget style={{ width: 'match_parent', flexDirection: 'row', alignItems: 'center', flexGap: 8 }}>
          {x.latest ? <Avatar initials={x.latest.avatar.initials} color={x.latest.avatar.color} /> : null}
          <FlexWidget style={{ flex: 1, flexDirection: 'column' }}>
            <TextWidget text={x.latest ? `${x.latest.name} · ${x.latest.amount}` : x.noSms} style={{ fontSize: 11, color: p.text, fontWeight: '600' }} maxLines={1} truncate="END" />
            {x.latest ? <TextWidget text={x.latest.line} style={{ fontSize: 10, color: p.muted }} maxLines={1} /> : null}
          </FlexWidget>
          <CashButton p={p} m={m} label={x.cash} />
        </FlexWidget>
      ) : null}
    </Shell>
  );
}

export function CategoryWidget({ snap, width, height, dark }: Props) {
  const m = widgetModel(snap, width, height);
  const x = detailModel(snap);
  const p = widgetPalette(dark, m.level);
  const inner = Math.max(100, width - PAD * 2);
  const grid = height >= 150;
  const rows = [x.categories.slice(0, 2), x.categories.slice(2, 4)].filter((r) => r.length > 0);

  return (
    <Shell p={p} m={m}>
      <FlexWidget style={{ width: 'match_parent', flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', flexGap: 6 }}>
        <FlexWidget style={{ flex: 1, flexDirection: 'column' }} clickAction="OPEN_APP" accessibilityLabel={`${x.todaysSpending}: ${x.spentToday}`}>
          <TextWidget text={x.todaysSpending} style={{ fontSize: 11, color: p.muted, fontWeight: '600' }} maxLines={1} />
          <FlexWidget style={{ flexDirection: 'row', alignItems: 'center', flexGap: 6 }}>
            <TextWidget text={x.spentToday} style={{ fontSize: 20, color: p.text, fontWeight: 'bold' }} maxLines={1} />
            {x.leftShort && width >= 250 ? <TextWidget text={`· ${x.leftShort}`} style={{ fontSize: 11, color: m.tone === 'over' ? p.alert : p.muted }} maxLines={1} /> : null}
          </FlexWidget>
        </FlexWidget>
        <FlexWidget style={{ backgroundColor: p.accent, borderRadius: 10, paddingHorizontal: 8, paddingVertical: 3 }}>
          <TextWidget text={x.txns} style={{ fontSize: 11, color: p.accentText, fontWeight: 'bold' }} maxLines={1} />
        </FlexWidget>
        <ActionButton kind="add" p={p} m={m} size={24} />
      </FlexWidget>

      {/* Segmented bar: one flex-weighted piece per category */}
      <FlexWidget style={{ width: inner, height: 8, borderRadius: 4, backgroundColor: p.track, flexDirection: 'row', flexGap: 3 }}>
        {x.segments.map((s, i) => (
          <FlexWidget key={i} style={{ flex: Math.max(1, Math.round(s.weight * 100)), height: 8, borderRadius: 4, backgroundColor: s.color as Hex }} />
        ))}
      </FlexWidget>

      {grid ? (
        rows.length === 0 ? (
          <TextWidget text={x.noSpending} style={{ fontSize: 12, color: p.muted }} maxLines={1} />
        ) : (
          <FlexWidget style={{ width: 'match_parent', flexDirection: 'column', flexGap: 6 }}>
            {rows.map((row, r) => (
              <FlexWidget key={r} style={{ width: 'match_parent', flexDirection: 'row', flexGap: 6 }}>
                {row.map((c, i) => (
                  <FlexWidget key={i} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', flexGap: 6, backgroundColor: p.chip, borderRadius: 10, paddingHorizontal: 8, paddingVertical: 6 }}>
                    <FlexWidget style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: c.color as Hex }} />
                    <FlexWidget style={{ flex: 1 }}>
                      <TextWidget text={c.name} style={{ fontSize: 11, color: p.text, fontWeight: '600' }} maxLines={1} truncate="END" />
                    </FlexWidget>
                    <TextWidget text={c.amount} style={{ fontSize: 11, color: p.text, fontWeight: 'bold' }} maxLines={1} />
                  </FlexWidget>
                ))}
                {row.length === 1 ? <FlexWidget style={{ flex: 1 }} /> : null}
              </FlexWidget>
            ))}
          </FlexWidget>
        )
      ) : null}

      <FlexWidget style={{ width: 'match_parent', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexGap: 8 }}>
        <TextWidget text={x.sources.map((s) => `${s.label} ${s.amount}`).join('   ') || x.noSpending} style={{ fontSize: 11, color: p.muted, fontWeight: '600' }} maxLines={1} truncate="END" />
        <TextWidget text={x.etb} style={{ fontSize: 11, color: p.accent, fontWeight: 'bold' }} maxLines={1} />
      </FlexWidget>
    </Shell>
  );
}

/** True-black tile whatever the theme; accents still follow the monthly budget. */
function amoled(p: WidgetPalette): WidgetPalette {
  return { ...p, bg: '#000000', bg2: '#0A0F0B', chip: '#151B16', track: '#232B24', text: '#F4F8F2', muted: '#AEB9B0' };
}

export function WeeklyPaceWidget({ snap, width, height }: Props) {
  const m = widgetModel(snap, width, height);
  const x = detailModel(snap);
  const p = amoled(widgetPalette(true, m.level));
  const inner = Math.max(100, width - PAD * 2);
  const tiles = height >= 190;
  const labels = height >= 130;
  const chartH = Math.round(Math.max(28, height - PAD * 2 - 44 - 22 - (labels ? 14 : 0) - (tiles ? 40 : 0) - 16));
  const art = weekSvg({
    width: inner - 16,
    height: chartH,
    bars: x.bars,
    goal: m.weekGoal,
    accent: '#A3E635',
    accentDeep: '#4D7C0F',
    alert: '#F87171',
    track: p.track,
    line: p.muted,
  });

  return (
    <Shell p={p} m={m}>
      <FlexWidget style={{ width: 'match_parent', flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', flexGap: 6 }}>
        <FlexWidget style={{ flex: 1, flexDirection: 'column' }} clickAction="OPEN_APP" accessibilityLabel={`${x.dailyLeftLabel}: ${x.left}`}>
          <TextWidget text={x.dailyLeftLabel} style={{ fontSize: 11, color: p.muted, fontWeight: '600' }} maxLines={1} />
          <TextWidget text={x.left} style={{ fontSize: 22, color: headlineColor(p, m), fontWeight: 'bold' }} maxLines={1} />
        </FlexWidget>
        <FlexWidget style={{ backgroundColor: p.chip, borderRadius: 10, paddingHorizontal: 8, paddingVertical: 3, borderWidth: 1, borderColor: p.accent }}>
          <TextWidget text={x.streakChip} style={{ fontSize: 11, color: p.accent, fontWeight: 'bold' }} maxLines={1} />
        </FlexWidget>
        {width >= 220 ? <ActionButton kind="refresh" p={p} m={m} size={24} /> : null}
        <ActionButton kind="add" p={p} m={m} size={24} />
      </FlexWidget>

      <FlexWidget style={{ width: 'match_parent', flexDirection: 'column', flexGap: 4, backgroundColor: p.chip, borderRadius: 14, padding: 8 }}>
        <FlexWidget style={{ width: 'match_parent', flexDirection: 'row', justifyContent: 'space-between', flexGap: 6 }}>
          <TextWidget text={x.weekTitle} style={{ fontSize: 11, color: p.text, fontWeight: '600' }} maxLines={1} />
          <TextWidget text={x.avg} style={{ fontSize: 11, color: p.accent, fontWeight: 'bold' }} maxLines={1} />
        </FlexWidget>
        <SvgWidget svg={art} style={{ width: inner - 16, height: chartH }} />
        {labels ? (
          <FlexWidget style={{ width: inner - 16, flexDirection: 'row' }}>
            {x.bars.map((b, i) => (
              <FlexWidget key={i} style={{ flex: 1, alignItems: 'center' }}>
                <TextWidget text={b.label} style={{ fontSize: 10, color: b.today ? p.accent : p.muted, fontWeight: b.today ? 'bold' : 'normal' }} maxLines={1} />
              </FlexWidget>
            ))}
          </FlexWidget>
        ) : null}
      </FlexWidget>

      {tiles ? (
        <FlexWidget style={{ width: 'match_parent', flexDirection: 'row', flexGap: 6 }}>
          <Tile p={p} label={x.topTodayLabel} value={x.topToday} />
          <Tile p={p} label={x.smsTodayLabel} value={x.smsToday} />
        </FlexWidget>
      ) : null}
    </Shell>
  );
}

/** Light frosted card whatever the theme; the header strip carries the budget colour. */
const FROST: WidgetPalette = { ...widgetPalette(false, 'ok'), bg: '#FFFFFF', bg2: '#E9F7EE', chip: '#F1F8F3' };

export function SmsFeedWidget({ snap, width, height }: Props) {
  const m = widgetModel(snap, width, height);
  const x = detailModel(snap);
  const head = widgetPalette(true, m.level);
  const p = FROST;
  const rows = height >= 200 ? 3 : height >= 150 ? 2 : height >= 110 ? 1 : 0;

  return (
    <Shell p={p} m={m} pad={8}>
      <FlexWidget
        style={{ width: 'match_parent', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexGap: 8, borderRadius: 16, paddingHorizontal: 12, paddingVertical: 8, backgroundColor: head.bg, backgroundGradient: { from: head.bg, to: head.bg2, orientation: 'LEFT_RIGHT' } }}>
        <FlexWidget style={{ flex: 1, flexDirection: 'column' }} clickAction="OPEN_APP" accessibilityLabel={`${x.leftLabel}: ${x.left}`}>
          <TextWidget text={m.label} style={{ fontSize: 10, color: head.muted, fontWeight: '600' }} maxLines={1} />
          <TextWidget text={x.left} style={{ fontSize: 18, color: m.tone === 'over' ? head.alert : head.text, fontWeight: 'bold' }} maxLines={1} />
        </FlexWidget>
        <CashButton p={head} m={m} label={x.cash} height={26} />
      </FlexWidget>

      {rows > 0 ? (
        <FlexWidget style={{ width: 'match_parent', flex: 1, flexDirection: 'column', flexGap: 5, paddingHorizontal: 4, paddingTop: 6 }}>
          <FlexWidget style={{ width: 'match_parent', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <TextWidget text={x.recentSms} style={{ fontSize: 11, color: p.text, fontWeight: 'bold' }} maxLines={1} />
            <FlexWidget style={{ flexDirection: 'row', alignItems: 'center', flexGap: 4, backgroundColor: '#DCFCE7', borderRadius: 8, paddingHorizontal: 6, paddingVertical: 2 }}>
              <FlexWidget style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: '#16A34A' }} />
              <TextWidget text={x.live} style={{ fontSize: 10, color: '#166534', fontWeight: 'bold' }} maxLines={1} />
            </FlexWidget>
          </FlexWidget>
          {x.feed.length === 0 ? (
            <TextWidget text={x.nothing} style={{ fontSize: 12, color: p.muted }} maxLines={1} />
          ) : (
            x.feed.slice(0, rows).map((r, i) => (
              <FlexWidget key={i} style={{ width: 'match_parent', flexDirection: 'row', alignItems: 'center', flexGap: 8, backgroundColor: p.chip, borderRadius: 12, paddingHorizontal: 8, paddingVertical: 5 }}>
                <Avatar initials={r.avatar.initials} color={r.avatar.color} size={24} />
                <FlexWidget style={{ flex: 1, flexDirection: 'column' }}>
                  <TextWidget text={r.name} style={{ fontSize: 12, color: p.text, fontWeight: '600' }} maxLines={1} truncate="END" />
                  <TextWidget text={r.sub} style={{ fontSize: 10, color: p.muted }} maxLines={1} truncate="END" />
                </FlexWidget>
                <TextWidget text={r.amount} style={{ fontSize: 12, color: r.credit ? p.credit : p.text, fontWeight: 'bold' }} maxLines={1} />
              </FlexWidget>
            ))
          )}
        </FlexWidget>
      ) : null}
    </Shell>
  );
}
