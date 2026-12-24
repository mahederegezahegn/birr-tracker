'use no memo';
/**
 * Home-screen widget "Daily budget" (name 'DailyBudget', kept so widgets already placed keep working).
 * Rendered by react-native-android-widget into native RemoteViews: only its primitives (no RN views,
 * no hooks, no animation: home-screen widgets are still pictures). Words and numbers come from
 * widgetModel(); the tile colour follows the monthly budget (budgetLevel()). Layout by size:
 *   narrow  (< 250dp wide)  → label, big "left / over today" amount, bar, goal · spent
 *   wide                    → + status chip, goal and spent beside the number, refresh / add buttons
 *   tall    (>= 180dp high) → + the last 3 transactions
 */
import { widgetModel } from './model';
import { ActionButton, Bar, headlineColor, PAD, Shell, StatusChip } from './parts';
import { FlexWidget, TextWidget } from './primitives';
import type { WidgetSnapshot } from './snapshot';
import { widgetPalette } from './theme';

export function DailyBudgetWidget({ snap, width, height, dark }: { snap: WidgetSnapshot; width: number; height: number; dark: boolean }) {
  const m = widgetModel(snap, width, height);
  const p = widgetPalette(dark, m.level);
  const inner = Math.max(80, width - PAD * 2);
  const head = headlineColor(p, m);
  const label = m.tone === 'over' ? p.alert : p.muted;

  const recent = m.tall ? (
    <FlexWidget style={{ width: 'match_parent', flexDirection: 'column', flexGap: 6, backgroundColor: p.chip, borderRadius: 14, padding: 10 }}>
      <TextWidget text={m.recentTitle} style={{ fontSize: 11, color: p.muted, fontWeight: '600' }} maxLines={1} />
      {m.recent.length === 0 ? (
        <TextWidget text={m.nothing} style={{ fontSize: 12, color: p.muted }} />
      ) : (
        m.recent.map((r, i) => (
          <FlexWidget key={i} style={{ width: 'match_parent', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexGap: 8 }}>
            <FlexWidget style={{ flex: 1 }}>
              <TextWidget text={r.name} style={{ fontSize: 12, color: p.text }} maxLines={1} truncate="END" />
            </FlexWidget>
            <TextWidget text={r.amount} style={{ fontSize: 12, color: r.credit ? p.credit : p.text, fontWeight: '600' }} />
          </FlexWidget>
        ))
      )}
    </FlexWidget>
  ) : null;

  if (!m.wide) {
    return (
      <Shell p={p} m={m}>
        <FlexWidget style={{ width: 'match_parent', flexDirection: 'column', flexGap: 4 }}>
          <FlexWidget style={{ width: 'match_parent', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <FlexWidget style={{ flex: 1 }}>
              <TextWidget text={m.label} style={{ fontSize: 12, color: label, fontWeight: '600' }} maxLines={1} truncate="END" />
            </FlexWidget>
            <ActionButton kind="add" p={p} m={m} size={22} />
          </FlexWidget>
          <TextWidget text={m.headline} clickAction="OPEN_APP" style={{ fontSize: 26, color: head, fontWeight: 'bold' }} maxLines={1} truncate="END" />
          {m.ratio != null ? <Bar p={p} width={inner} ratio={m.ratio} /> : null}
          <TextWidget text={m.goalSpentLine ?? m.hint ?? ''} style={{ fontSize: 11, color: p.muted, fontWeight: '500' }} maxLines={2} truncate="END" />
        </FlexWidget>
        {recent}
      </Shell>
    );
  }

  return (
    <Shell p={p} m={m}>
      {/* Label row */}
      <FlexWidget style={{ width: 'match_parent', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexGap: 6 }}>
        <FlexWidget style={{ flex: 1, flexDirection: 'row', alignItems: 'center', flexGap: 6 }}>
          <FlexWidget style={{ width: 20, height: 20, borderRadius: 10, backgroundColor: p.accent, alignItems: 'center', justifyContent: 'center' }}>
            <TextWidget text="ብ" style={{ fontSize: 11, color: p.accentText, fontWeight: 'bold' }} />
          </FlexWidget>
          <TextWidget text={m.label} style={{ fontSize: 12, color: label, fontWeight: '600' }} maxLines={1} truncate="END" />
        </FlexWidget>
        <StatusChip p={p} m={m} />
        <ActionButton kind="refresh" p={p} m={m} size={24} />
        <ActionButton kind="add" p={p} m={m} size={24} />
      </FlexWidget>

      {/* Big number + goal / spent */}
      <FlexWidget style={{ width: 'match_parent', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexGap: 8 }}>
        <FlexWidget style={{ flex: 1 }} clickAction="OPEN_APP">
          <TextWidget text={m.headline} style={{ fontSize: 28, color: head, fontWeight: 'bold' }} maxLines={1} truncate="END" />
        </FlexWidget>
        {m.goal && m.spent ? (
          <FlexWidget style={{ flexDirection: 'column', alignItems: 'flex-end', flexGap: 2 }}>
            <TextWidget text={m.goal} style={{ fontSize: 12, color: p.text, fontWeight: '600', textAlign: 'right' }} maxLines={1} />
            <TextWidget text={m.spent} style={{ fontSize: 12, color: p.muted, textAlign: 'right' }} maxLines={1} />
          </FlexWidget>
        ) : m.hint ? (
          <FlexWidget style={{ width: Math.round(inner * 0.42) }}>
            <TextWidget text={m.hint} style={{ fontSize: 11, color: p.muted, textAlign: 'right' }} maxLines={2} truncate="END" />
          </FlexWidget>
        ) : null}
      </FlexWidget>

      {m.ratio != null ? <Bar p={p} width={inner} ratio={m.ratio} height={10} /> : null}
      {m.kind ?<TextWidget text={m.kind} style={{ fontSize: 11, color: p.muted }} maxLines={1} /> : null}

      {recent}
    </Shell>
  );
}
