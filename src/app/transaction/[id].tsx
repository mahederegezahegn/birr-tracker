import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ScrollView, Switch, TextInput, View } from 'react-native';

import { formatEtb, parseEtbInput } from '@/data/money';
import { actions, hasRuleFor, useAppState } from '@/data/store';
import { useT } from '@/i18n';
import { isFallbackName } from '@/import/pipeline';
import { radius, space, useColors } from '@/theme';
import { CategoryIcon } from '@/ui/finance';
import { Screen, toast } from '@/ui/layout';
import { AppText, Button, Card, Chip, EmptyState, FadeIn, Icon, IconButton, Pill } from '@/ui/primitives';

export default function TransactionDetail() {
  const c = useColors();
  const s = useAppState();
  const { t, categoryName } = useT();
  const { id } = useLocalSearchParams<{ id: string }>();
  const tx = s.transactions.find((x) => x.id === id);

  const [categoryId, setCategoryId] = useState(tx?.categoryId ?? 'other');
  const [note, setNote] = useState(tx?.note ?? '');
  const [internal, setInternal] = useState(tx?.isInternalTransfer ?? false);
  // Manual (cash) entries only: SMS amounts, payee and time stay as the bank reported them.
  const [amountText, setAmountText] = useState(tx ? String(tx.amount / 100) : '');
  const [payee, setPayee] = useState(tx?.counterparty ?? '');
  const [when, setWhen] = useState(tx?.occurredAt ?? 0);
  const [confirmDelete, setConfirmDelete] = useState(false);

  // The delete button needs a second tap within 4 s.
  useEffect(() => {
    if (!confirmDelete) return;
    const timer = setTimeout(() => setConfirmDelete(false), 4000);
    return () => clearTimeout(timer);
  }, [confirmDelete]);

  if (!tx) return <EmptyState icon="file-question-outline" title="Transaction not found" />;

  const account = s.accounts.find((a) => a.id === tx.accountId);
  const category = s.categories.find((x) => x.id === categoryId);
  const choices = s.categories.filter((x) => x.kind === (tx.direction === 'credit' ? 'income' : 'expense') && x.id !== 'internal');
  const isCredit = tx.direction === 'credit';
  const manual = tx.source !== 'sms';
  const parsedAmount = manual ? parseEtbInput(amountText) : tx.amount;
  const shownAmount = manual ? (parsedAmount ?? 0) : tx.amount;
  const dateText = new Date(manual ? when : tx.occurredAt).toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' });

  const save = () => {
    if (manual && !parsedAmount) return toast(t('enterAmount'));
    actions.updateTransaction(tx.id, { categoryId, note: note.trim() || undefined, isInternalTransfer: internal });
    if (manual && parsedAmount) actions.editManualTransaction(tx.id, { amount: parsedAmount, counterparty: payee.trim() || tx.counterparty, occurredAt: when });
    toast(t('saved'));
    router.back();
  };

  const remove = () => {
    if (!confirmDelete) return setConfirmDelete(true);
    actions.deleteTransaction(tx.id);
    toast(t('exDeleted'));
    router.back();
  };

  const shiftDay = (by: number) => {
    const d = new Date(when);
    d.setDate(d.getDate() + by);
    if (d.getTime() <= Date.now()) setWhen(d.getTime());
  };

  // Category learning: offer "Always put {merchant} in {category}?" once the category was changed,
  // unless a rule already covers this payee (same flow as Activity's recategorise).
  const merchant = tx.counterparty.trim();
  const ruleExists = hasRuleFor(s.rules, merchant);
  // No rule for names the app generated ("CBE transfer", "ATM withdrawal"): they cover every such payment.
  const canLearn = !!merchant && !isFallbackName(merchant) && !internal && !ruleExists && categoryId !== 'internal';
  const offerLearn = canLearn && tx.source === 'sms' && categoryId !== tx.categoryId;

  const createRule = () => {
    // Use the merchant name as the match text; the user can refine it in Categories & rules.
    // Save the chosen category on this transaction too, then file matching past rows.
    actions.updateTransaction(tx.id, { categoryId });
    const moved = actions.learnCategory(merchant, categoryId);
    const name = categoryName(category);
    toast(moved > 0 ? t('ui3RuleLearnedPast', { category: name, n: moved }) : t('ruleCreated', { text: merchant, category: name }));
  };

  return (
    <Screen footer={<Button label={t('saveChanges')} onPress={save} />}>
      <Card style={{ alignItems: 'center', gap: space.sm, marginTop: space.sm, paddingVertical: space.xl }}>
        <CategoryIcon category={category} size={48} />
        <AppText variant="label">{manual ? payee || tx.counterparty : tx.counterparty}</AppText>
        <AppText variant="display" color={isCredit ? c.credit : c.text} style={{ fontVariant: ['tabular-nums'] }}>
          {formatEtb(shownAmount, { precise: true, sign: isCredit ? '+' : '-' })}
        </AppText>
        <View style={{ flexDirection: 'row', gap: 6 }}>
          <Pill label={`${account?.label ?? t('cash')} · ${dateText}`} />
          {internal && <Pill tone="warning" label={t('internalTransfer')} />}
        </View>
      </Card>

      {manual ? (
        <Card style={{ marginTop: space.md, gap: space.sm }}>
          <AppText variant="caption" muted>
            {t('amount')}
          </AppText>
          <TextInput
            value={amountText}
            onChangeText={setAmountText}
            keyboardType="decimal-pad"
            accessibilityLabel={t('amount')}
            style={[fieldStyle(c), { fontSize: 22, fontWeight: '700', fontVariant: ['tabular-nums'] }]}
          />
          <AppText variant="caption" muted>
            {t('payee')}
          </AppText>
          <TextInput value={payee} onChangeText={setPayee} placeholder={t('wherePlaceholder')} placeholderTextColor={c.textMuted} accessibilityLabel={t('payee')} style={fieldStyle(c)} />
          <AppText variant="caption" muted>
            {t('exWhen')}
          </AppText>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
            <IconButton icon="chevron-left" label={t('exDayEarlier')} onPress={() => shiftDay(-1)} />
            <AppText variant="label" style={{ flex: 1, textAlign: 'center' }}>
              {dateText}
            </AppText>
            <IconButton icon="chevron-right" label={t('exDayLater')} onPress={() => shiftDay(1)} />
          </View>
        </Card>
      ) : (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: space.md }}>
          <Icon name="lock-outline" size={14} color={c.textMuted} />
          <AppText variant="caption" muted style={{ flex: 1 }}>
            {t('exSmsLocked')}
          </AppText>
        </View>
      )}

      <Card style={{ marginTop: space.md, paddingVertical: space.sm }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 8 }}>
          <AppText muted>{t('account')}</AppText>
          <AppText variant="mono">{account ? `${account.label} ${account.masked}` : t('cashWallet')}</AppText>
        </View>
        <View style={{ height: 1, backgroundColor: c.outlineVariant }} />
        <View style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 8, gap: space.md }}>
          <View style={{ flex: 1 }}>
            <AppText variant="label">{t('markInternal')}</AppText>
            <AppText variant="caption" muted>
              {t('markInternalHint')}
            </AppText>
          </View>
          <Switch value={internal} onValueChange={setInternal} trackColor={{ true: c.primary, false: c.outlineVariant }} thumbColor={c.surfaceBright} accessibilityLabel={t('markInternal')} />
        </View>
      </Card>

      {!internal && (
        <>
          <AppText variant="caption" muted style={{ marginTop: space.lg, marginBottom: space.sm }}>
            {t('category')}
          </AppText>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm }}>
            {choices.map((cat) => (
              <Chip key={cat.id} label={categoryName(cat)} selected={categoryId === cat.id} onPress={() => setCategoryId(cat.id)} />
            ))}
          </ScrollView>
          {offerLearn && (
            <FadeIn>
              <View style={{ marginTop: space.sm, flexDirection: 'row', alignItems: 'center', gap: space.sm, backgroundColor: c.secondaryContainer, borderRadius: radius.md, padding: space.sm, paddingLeft: space.md }}>
                <Icon name="auto-fix" size={18} color={c.onSecondaryContainer} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <AppText variant="label" color={c.onSecondaryContainer} numberOfLines={2}>
                    {t('ui3RuleOfferOne', { merchant, category: categoryName(category) })}
                  </AppText>
                  <AppText variant="caption" color={c.onSecondaryContainer} style={{ opacity: 0.85 }}>
                    {t('ui3RuleOfferHint')}
                  </AppText>
                </View>
                <Button label={t('ui3RuleOfferYes')} compact onPress={createRule} />
              </View>
            </FadeIn>
          )}
        </>
      )}

      {tx.rawSms && (
        <>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: space.lg, marginBottom: space.sm }}>
            <AppText variant="caption" muted>
              {t('originalSms')}
            </AppText>
            {tx.reference && (
              <AppText variant="mono" muted>
                Ref: {tx.reference}
              </AppText>
            )}
          </View>
          <View style={{ backgroundColor: c.surfaceContainer, borderRadius: radius.md, padding: space.md }}>
            <AppText variant="mono" selectable style={{ lineHeight: 18 }}>
              {tx.rawSms}
            </AppText>
          </View>
        </>
      )}

      <AppText variant="caption" muted style={{ marginTop: space.lg, marginBottom: space.sm }}>
        {t('note')}
      </AppText>
      <TextInput
        value={note}
        onChangeText={setNote}
        placeholder={t('notePlaceholder')}
        placeholderTextColor={c.textMuted}
        accessibilityLabel={t('note')}
        style={{ backgroundColor: c.surfaceBright, borderWidth: 1, borderColor: c.outlineVariant, borderRadius: radius.md, padding: space.md, color: c.text, fontSize: 15 }}
      />

      {canLearn && !offerLearn && !isCredit && <Button label={t('createRule')} kind="tonal" icon="auto-fix" onPress={createRule} style={{ marginTop: space.lg }} />}
      <Button label={confirmDelete ? t('exTapAgain') : t('exDeleteTx')} kind="danger" icon="trash-can-outline" onPress={remove} style={{ marginTop: space.md }} />
    </Screen>
  );
}

const fieldStyle = (c: ReturnType<typeof useColors>) =>
  ({ backgroundColor: c.surfaceContainer, borderRadius: radius.md, padding: space.md, color: c.text, fontSize: 15, outlineWidth: 0 }) as const;
