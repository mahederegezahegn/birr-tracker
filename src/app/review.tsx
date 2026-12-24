import { router } from 'expo-router';
import { useState } from 'react';
import { TextInput, View } from 'react-native';

import { parseEtbInput } from '@/data/money';
import { actions, useApp } from '@/data/store';
import type { Direction, ReviewItem } from '@/data/types';
import { useT } from '@/i18n';
import { radius, space, useColors } from '@/theme';
import { Screen, toast } from '@/ui/layout';
import { AppText, Button, Card, EmptyState, Pill, Segmented } from '@/ui/primitives';

function ReviewCard({ item }: { item: ReviewItem }) {
  const c = useColors();
  const { t } = useT();
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState(item.suggestedAmount ? String(item.suggestedAmount / 100) : '');
  const [direction, setDirection] = useState<Direction>('debit');
  const [payee, setPayee] = useState('');
  const date = new Date(item.receivedAt).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

  const fix = () => {
    const value = parseEtbInput(amount);
    if (!value) return toast(t('enterAmount'));
    actions.resolveReview(item, { amount: value, direction, counterparty: payee.trim() });
    toast(t('saved'));
  };

  const input = { backgroundColor: c.surfaceBright, borderWidth: 1, borderColor: c.outlineVariant, borderRadius: radius.md, padding: space.md, color: c.text, fontSize: 15 };

  return (
    <Card style={[{ gap: space.md }, open && { borderColor: c.warning, borderWidth: 1.5 }]}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Pill tone="warning" label={item.senderLabel} />
        <AppText variant="caption" muted>
          {date}
        </AppText>
      </View>
      <View style={{ backgroundColor: c.surfaceContainer, borderRadius: radius.md, padding: space.md }}>
        <AppText variant="mono" selectable style={{ lineHeight: 18 }}>
          {item.body}
        </AppText>
      </View>
      {open && (
        <>
          <View style={{ flexDirection: 'row', gap: space.sm }}>
            <View style={{ flex: 1, gap: 4 }}>
              <AppText variant="caption" muted>
                {t('amount')}
              </AppText>
              <TextInput value={amount} onChangeText={setAmount} keyboardType="decimal-pad" style={input} accessibilityLabel={t('amount')} />
            </View>
            <View style={{ flex: 1, gap: 4 }}>
              <AppText variant="caption" muted>
                {t('type')}
              </AppText>
              <Segmented
                value={direction}
                onChange={setDirection}
                options={[
                  { value: 'debit', label: t('debit') },
                  { value: 'credit', label: t('credit') },
                ]}
              />
            </View>
          </View>
          <TextInput value={payee} onChangeText={setPayee} placeholder={t('payee')} placeholderTextColor={c.textMuted} style={input} accessibilityLabel={t('payee')} />
        </>
      )}
      <View style={{ flexDirection: 'row', gap: space.sm, flexWrap: 'wrap' }}>
        <Button compact label={open ? t('fixSave') : t('fix')} onPress={open ? fix : () => setOpen(true)} />
        <Button compact kind="tonal" label={t('createRule')} onPress={() => router.push('/categories')} />
        <Button compact kind="text" label={t('ignore')} onPress={() => actions.ignoreReview(item.id)} />
      </View>
    </Card>
  );
}

export default function ReviewScreen() {
  const { t } = useT();
  const reviews = useApp((s) => s.reviews);
  return (
    <Screen>
      <AppText variant="caption" muted style={{ marginTop: space.sm }}>
        {t('unparsedSms')} · {reviews.length}
      </AppText>
      {reviews.length === 0 ? (
        <EmptyState icon="check-decagram-outline" title={t('allReviewed')} />
      ) : (
        <View style={{ gap: space.md, marginTop: space.md }}>
          {reviews.map((r) => (
            <ReviewCard key={r.id} item={r} />
          ))}
        </View>
      )}
    </Screen>
  );
}
