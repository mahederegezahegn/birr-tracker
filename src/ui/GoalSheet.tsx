import { useState } from 'react';
import { TextInput, View } from 'react-native';

import { formatEtb, parseEtbInput } from '@/data/money';
import type { DailyBudget } from '@/data/selectors';
import { actions } from '@/data/store';
import type { Santim } from '@/data/types';
import { useT } from '@/i18n';
import { radius, space, useColors } from '@/theme';

import { Sheet, toast } from './layout';
import { formatBirr, toWholeBirr } from './finance';
import { AppText, Button, Chip } from './primitives';

/** Santim → text for the amount field ("1250" or "1250.50"). */
const toInput = (amount: Santim) => (amount % 100 === 0 ? String(amount / 100) : (amount / 100).toFixed(2));

/** Rounds to whole birr, at least 1 birr. */
const wholeBirr = (amount: Santim) => Math.max(100, Math.round(amount / 100) * 100);

/**
 * Bottom sheet to set (or clear) a spending goal for today only. Shows the automatic goal from the
 * monthly budget so the user can see what they are replacing.
 */
export function GoalSheet({ visible, onClose, daily }: { visible: boolean; onClose: () => void; daily: DailyBudget | null }) {
  const { t } = useT();
  return (
    <Sheet visible={visible} onClose={onClose} title={t('todaysGoal')}>
      {/* Mounted only while open so the field is prefilled with the current goal each time. */}
      {visible && <GoalForm daily={daily} onDone={onClose} />}
    </Sheet>
  );
}

function GoalForm({ daily, onDone }: { daily: DailyBudget | null; onDone: () => void }) {
  const c = useColors();
  const { t } = useT();
  const [text, setText] = useState(() => (daily && daily.allowance >= 100 ? toInput(toWholeBirr(daily.allowance)) : ''));
  const auto = toWholeBirr(daily?.autoAllowance ?? 0);
  const hasMonthly = !!daily && daily.monthLimit > 0;
  const base = parseEtbInput(text) ?? daily?.allowance ?? 0;

  const save = () => {
    const amount = parseEtbInput(text);
    if (!amount) return toast(t('enterAmount'));
    actions.setDailyGoal(amount);
    toast(t('goalSaved', { amount: formatEtb(amount) }));
    onDone();
  };

  const backToAuto = () => {
    actions.setDailyGoal(null);
    toast(t('goalBackToAuto'));
    onDone();
  };

  return (
    <>
      <AppText variant="caption" muted>
        {t('goalSheetHint')}
      </AppText>
      <AppText variant="label" style={{ fontVariant: ['tabular-nums'] }}>
        {hasMonthly ? t('autoGoalForToday', { amount: formatBirr(auto) }) : t('autoGoalNeedsBudget')}
      </AppText>

      <TextInput
        value={text}
        onChangeText={setText}
        keyboardType="decimal-pad"
        placeholder="500"
        placeholderTextColor={c.textMuted}
        accessibilityLabel={t('goalAmount')}
        autoFocus={!daily}
        onSubmitEditing={save}
        style={{ backgroundColor: c.surfaceContainer, borderRadius: radius.md, padding: space.md, fontSize: 22, fontWeight: '700', color: c.text }}
      />

      {base > 0 && (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
          {hasMonthly && auto > 0 && <Chip label={`${t('chipAuto')} · ${formatBirr(auto)}`} selected={parseEtbInput(text) === auto} onPress={() => setText(toInput(auto))} />}
          <Chip label="−20%" icon="minus" onPress={() => setText(toInput(wholeBirr(base * 0.8)))} />
          <Chip label="+20%" icon="plus" onPress={() => setText(toInput(wholeBirr(base * 1.2)))} />
        </View>
      )}

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
        {daily?.custom && <Button label={t('useAutoGoal')} kind="outline" icon="autorenew" style={{ flexGrow: 1, flexBasis: 140 }} onPress={backToAuto} />}
        <Button label={t('saveForToday')} icon="check" style={{ flexGrow: 2, flexBasis: 160 }} onPress={save} />
      </View>
    </>
  );
}
