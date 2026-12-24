import { router } from 'expo-router';
import { useState } from 'react';
import { TextInput, View } from 'react-native';

import { parseEtbInput } from '@/data/money';
import { actions, useApp } from '@/data/store';
import { useT } from '@/i18n';
import { radius, space, useColors } from '@/theme';
import { Screen, toast } from '@/ui/layout';
import { AnimChip, useReduceMotion } from '@/ui/expense';
import { AppText, Button, Card, Segmented } from '@/ui/primitives';

export default function AddCashScreen() {
  const c = useColors();
  const { t, categoryName } = useT();
  const categories = useApp((s) => s.categories);
  const expenseCategories = categories.filter((x) => x.kind === 'expense' && x.id !== 'internal');
  const [amount, setAmount] = useState('');
  const [categoryId, setCategoryId] = useState('transport');
  const [where, setWhere] = useState('');
  const [day, setDay] = useState<'today' | 'yesterday'>('today');
  const parsed = parseEtbInput(amount);
  const reduce = useReduceMotion();

  const save = () => {
    if (!parsed) return toast(t('enterAmount'));
    const when = new Date();
    if (day === 'yesterday') when.setDate(when.getDate() - 1);
    actions.addCashExpense({ amount: parsed, categoryId, counterparty: where.trim(), occurredAt: when.getTime() });
    toast(t('saved'));
    router.back();
  };

  return (
    <Screen footer={<Button label={t('saveCashExpense')} icon="check" onPress={save} disabled={!parsed} />}>
      <Card tone="container" style={{ alignItems: 'center', marginTop: space.sm, gap: 4 }}>
        <AppText variant="caption" muted>
          {t('amountEtb')}
        </AppText>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
          <AppText variant="title" muted>
            ETB
          </AppText>
          <TextInput
            value={amount}
            onChangeText={setAmount}
            keyboardType="decimal-pad"
            placeholder="0"
            placeholderTextColor={c.outline}
            autoFocus
            accessibilityLabel={t('amountEtb')}
            style={{ fontSize: 36, fontWeight: '700', color: c.text, width: 170, textAlign: 'center', borderBottomWidth: 2, borderBottomColor: c.primary, paddingVertical: 4, outlineWidth: 0 }}
          />
        </View>
      </Card>

      <AppText variant="caption" muted style={{ marginTop: space.lg, marginBottom: space.sm }}>
        {t('category')}
      </AppText>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
        {expenseCategories.map((cat) => (
          <AnimChip key={cat.id} label={categoryName(cat)} icon={cat.icon} iconColor={cat.color} selected={categoryId === cat.id} onPress={() => setCategoryId(cat.id)} reduceMotion={reduce} />
        ))}
      </View>

      <AppText variant="caption" muted style={{ marginTop: space.lg, marginBottom: space.sm }}>
        {t('whereSpent')}
      </AppText>
      <TextInput
        value={where}
        onChangeText={setWhere}
        placeholder={t('wherePlaceholder')}
        placeholderTextColor={c.textMuted}
        accessibilityLabel={t('whereSpent')}
        style={{ backgroundColor: c.surfaceBright, borderWidth: 1, borderColor: c.outlineVariant, borderRadius: radius.md, padding: space.md, color: c.text, fontSize: 15 }}
      />

      <View style={{ flexDirection: 'row', gap: space.sm, marginTop: space.lg }}>
        <Card tone="container" style={{ flex: 1, gap: 2 }}>
          <AppText variant="caption" muted>
            {t('source')}
          </AppText>
          <AppText variant="label">{t('cashWallet')}</AppText>
        </Card>
        <View style={{ flex: 1.3, gap: 6 }}>
          <AppText variant="caption" muted>
            {t('date')}
          </AppText>
          <Segmented
            value={day}
            onChange={setDay}
            options={[
              { value: 'today', label: t('today') },
              { value: 'yesterday', label: t('yesterday') },
            ]}
          />
        </View>
      </View>
    </Screen>
  );
}
