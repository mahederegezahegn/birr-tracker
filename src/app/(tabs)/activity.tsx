import { router, type Href } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Animated, Platform, Pressable, ScrollView, SectionList, TextInput, View } from 'react-native';

import { buildSections, DEFAULT_FILTER, filterTransactions, isFilterActive, smsToday, summarize, type ActivityFilter, type FlowType, type RangeKey } from '@/data/activityFilter';
import { formatEtb, parseEtbInput } from '@/data/money';
import { relativeDayLabel } from '@/data/selectors';
import { actions, useAppState } from '@/data/store';
import type { Category, Transaction } from '@/data/types';
import { useT, type StringKey } from '@/i18n';
import { runSync, SyncBlockedError } from '@/sync/run';
import { radius, space, useColors } from '@/theme';
import { AnimChip, BANK_COLORS, BankAvatar, RuleOfferBar, SwipeRow, UndoBar, useReduceMotion, useRuleOffer } from '@/ui/expense';
import { CategoryIcon, TransactionRow, useCountUp } from '@/ui/finance';
import { MAX_WIDTH, Sheet, toast } from '@/ui/layout';
import { AppText, Button, EmptyState, FadeIn, Icon, IconButton, ListRow } from '@/ui/primitives';

const NATIVE = Platform.OS !== 'web';
/** Only the first rows get the entrance animation: long lists stay cheap. */
const ANIMATED_ROWS = 12;
const UNDO_MS = 5000;
/** Activity opens on this month; "Clear filters" comes back here. */
const ACTIVITY_DEFAULT: ActivityFilter = { ...DEFAULT_FILTER, range: 'month' };
const SWIPE_TIP = 'activitySwipe';

const RANGES: { value: RangeKey; label: StringKey }[] = [
  { value: 'all', label: 'allTime' },
  { value: 'week', label: 'exThisWeek' },
  { value: 'month', label: 'thisMonth' },
  { value: 'lastMonth', label: 'exLastMonth' },
];
const FLOWS: { value: FlowType; label: StringKey; icon: string }[] = [
  { value: 'spending', label: 'exSpending', icon: 'arrow-top-right' },
  { value: 'income', label: 'exIncome', icon: 'arrow-bottom-left' },
  { value: 'transfers', label: 'exTransfers', icon: 'swap-horizontal' },
];

type CatPicker = { ids: string[]; kind: Category['kind'] | null };

export default function ActivityScreen() {
  const c = useColors();
  const s = useAppState();
  const { t, language, categoryName } = useT();
  const reduce = useReduceMotion();
  // Captured once per visit; the list does not need to tick over at midnight.
  const [now] = useState(() => Date.now());
  const [filter, setFilter] = useState<ActivityFilter>(ACTIVITY_DEFAULT);
  const patch = (p: Partial<ActivityFilter>) => setFilter((f) => ({ ...f, ...p }));

  const [selectMode, setSelectMode] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const [collapsing, setCollapsing] = useState<Set<string>>(() => new Set());
  const [undo, setUndo] = useState<{ message: string; txs: Transaction[]; at: number } | null>(null);
  const [menuId, setMenuId] = useState<string | null>(null);
  const [catPicker, setCatPicker] = useState<CatPicker | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const [syncTab, setSyncTab] = useState<'notSent' | 'sent'>('notSent');
  const [sending, setSending] = useState(false);
  const [syncNote, setSyncNote] = useState<string | null>(null);

  const filtered = useMemo(() => filterTransactions(s.transactions, filter, now), [s.transactions, filter, now]);
  const sentCount = useMemo(() => filtered.reduce((n, tx) => (tx.syncedAt != null ? n + 1 : n), 0), [filtered]);
  const shown = useMemo(() => filtered.filter((tx) => (syncTab === 'sent' ? tx.syncedAt != null : tx.syncedAt == null)), [filtered, syncTab]);
  const sections = useMemo(() => buildSections(shown, filter.sort), [shown, filter.sort]);
  const summary = useMemo(() => summarize(filtered), [filtered]);
  const position = useMemo(() => new Map(filtered.slice(0, ANIMATED_ROWS).map((tx, i) => [tx.id, i])), [filtered]);
  const catById = useMemo(() => new Map(s.categories.map((x) => [x.id, x])), [s.categories]);
  const accById = useMemo(() => new Map(s.accounts.map((a) => [a.id, a])), [s.accounts]);
  const newSms = useMemo(() => smsToday(s.transactions, now), [s.transactions, now]);
  const menuTx = menuId ? s.transactions.find((x) => x.id === menuId) : undefined;
  // This month is the default view, so it does not count as an active filter.
  const active = isFilterActive({ ...filter, range: filter.range === ACTIVITY_DEFAULT.range ? 'all' : filter.range });
  const tipsSeen = s.settings.tipsSeen ?? [];
  const tipSeen = tipsSeen.includes(SWIPE_TIP);
  const markTipSeen = () => {
    if (!tipSeen) actions.updateSettings({ tipsSeen: [...tipsSeen, SWIPE_TIP] });
  };
  const ruleOffer = useRuleOffer();

  // Undo window: after UNDO_MS the deletion is final.
  useEffect(() => {
    if (!undo) return;
    const timer = setTimeout(() => setUndo(null), UNDO_MS);
    return () => clearTimeout(timer);
  }, [undo]);

  const showUndo = (txs: Transaction[]) => {
    if (!txs.length) return;
    const message = txs.length === 1 ? t('exDeleted') : t('exDeletedN', { n: txs.length });
    setUndo((prev) => ({ message, txs, at: (prev?.at ?? 0) + 1 }));
  };

  /** Single row: collapse animation first, then the store delete (see finishDelete). */
  const requestDelete = (id: string) => setCollapsing((prev) => new Set(prev).add(id));
  const finishDelete = (id: string) => {
    setCollapsing((prev) => {
      const next = new Set(prev);
      next.delete(id);
      return next;
    });
    const removed = actions.deleteTransaction(id);
    if (removed) showUndo([removed]);
  };

  const exitSelect = () => {
    setSelectMode(false);
    setSelected(new Set());
  };
  const toggle = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const bulkDelete = () => {
    showUndo(actions.deleteTransactions([...selected]));
    exitSelect();
  };

  const openDetail = (id: string) => router.push({ pathname: '/transaction/[id]', params: { id } });
  const kindOf = (tx: Transaction): Category['kind'] => (tx.direction === 'credit' ? 'income' : 'expense');

  const pickCategory = (cat: Category) => {
    if (!catPicker) return;
    const ids = new Set(catPicker.ids);
    const moved = s.transactions.filter((x) => ids.has(x.id) && x.categoryId !== cat.id);
    actions.recategorizeTransactions(catPicker.ids, cat.id);
    ruleOffer.propose(moved, cat.id);
    toast(t('exRecategorizedN', { n: catPicker.ids.length, category: categoryName(cat) }));
    setCatPicker(null);
    if (selectMode) exitSelect();
  };

  /** Sends the given transactions to the backend; shows a short result line under the header. */
  const sendTxs = async (txs: Transaction[]) => {
    if (sending || txs.length === 0) return;
    setSending(true);
    setSyncNote(null);
    try {
      const r = await runSync(txs);
      const parts = [t('syncSentN', { n: r.sent })];
      if (r.rejected.length) parts.push(t('syncRejectedN', { n: r.rejected.length }));
      if (r.notSent) parts.push(t('syncNotSentN', { n: r.notSent }));
      setSyncNote(parts.join(' · '));
    } catch (e) {
      if (e instanceof SyncBlockedError && e.message === 'login-required') router.push('/login' as Href);
      else setSyncNote(e instanceof SyncBlockedError ? t('syncInactive') : t('syncFailed'));
    } finally {
      setSending(false);
    }
  };

  const categoryChoices = s.categories.filter((x) => x.id !== 'internal');
  const pickerChoices = catPicker?.kind ? categoryChoices.filter((x) => x.kind === catPicker.kind) : categoryChoices;

  const header = (
    <View style={{ gap: space.md, paddingTop: space.sm, paddingBottom: space.sm }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: space.sm }}>
        <View style={{ flex: 1 }}>
          <AppText variant="headline">{t('exTitle')}</AppText>
          <AppText variant="caption" muted>
            {newSms > 0 ? t('exSmsToday', { n: newSms }) : t('exSmsTodayNone')}
          </AppText>
        </View>
        {newSms > 0 && <NewSmsPill label={t('exSmsPill', { n: newSms })} reduce={reduce} />}
      </View>

      <SummaryStrip spent={summary.spent} income={summary.income} count={summary.count} />

      {/* Sent / Not sent: what the backend has accepted. */}
      <View style={{ flexDirection: 'row', gap: space.sm, alignItems: 'center' }}>
        <AnimChip label={`${t('syncTabNotSent')} · ${filtered.length - sentCount}`} selected={syncTab === 'notSent'} onPress={() => setSyncTab('notSent')} reduceMotion={reduce} />
        <AnimChip label={`${t('syncTabSent')} · ${sentCount}`} selected={syncTab === 'sent'} onPress={() => setSyncTab('sent')} reduceMotion={reduce} />
        <View style={{ flex: 1 }} />
        {syncTab === 'notSent' && filtered.length - sentCount > 0 && (
          <Button label={sending ? t('syncSending') : t('syncSend')} kind="tonal" compact icon="cloud-upload-outline" disabled={sending} onPress={() => sendTxs(shown)} />
        )}
      </View>
      {syncNote && (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, backgroundColor: c.surfaceContainer, borderRadius: radius.md, paddingHorizontal: space.md, paddingVertical: 8 }}>
          <AppText variant="caption" style={{ flex: 1 }}>
            {syncNote}
          </AppText>
          <Button label={t('syncRetry')} kind="text" compact onPress={() => sendTxs(shown)} />
        </View>
      )}

      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end' }}>
        <IconButton
          icon={filter.sort === 'newest' ? 'sort-clock-descending-outline' : 'sort-numeric-descending'}
          label={filter.sort === 'newest' ? t('exSortNewest') : t('exSortLargest')}
          color={filter.sort === 'largest' ? c.primary : c.textMuted}
          onPress={() => patch({ sort: filter.sort === 'newest' ? 'largest' : 'newest' })}
        />
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm, alignItems: 'center' }}>
        {RANGES.map((r) => (
          <AnimChip key={r.value} label={t(r.label)} icon={r.value === 'all' ? 'calendar-blank-outline' : undefined} selected={filter.range === r.value} onPress={() => patch({ range: r.value })} reduceMotion={reduce} />
        ))}
        <View style={{ width: 1, height: 22, backgroundColor: c.outlineVariant, marginHorizontal: 2 }} />
        {FLOWS.map((fl) => (
          <AnimChip key={fl.value} label={t(fl.label)} icon={fl.icon} selected={filter.flow === fl.value} onPress={() => patch({ flow: filter.flow === fl.value ? 'all' : fl.value })} reduceMotion={reduce} />
        ))}
      </ScrollView>

      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end' }}>
        {!selectMode && <Button label={t('cash')} kind="tonal" compact icon="plus" onPress={() => setAddOpen(true)} />}
        {filtered.length > 0 && !selectMode && <Button label={t('exSelect')} kind="text" compact icon="checkbox-multiple-marked-outline" onPress={() => setSelectMode(true)} />}
      </View>

      {/* One-time tip: hidden once dismissed or after the first swipe. */}
      {!tipSeen && filtered.length > 0 && (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, backgroundColor: c.secondaryContainer, borderRadius: radius.md, paddingLeft: space.md, paddingRight: 4, paddingVertical: 4 }}>
          <Icon name="gesture-swipe-horizontal" size={18} color={c.onSecondaryContainer} />
          <AppText variant="caption" color={c.onSecondaryContainer} style={{ flex: 1 }}>
            {t('exSwipeTip')}
          </AppText>
          <Button label={t('ui3GotIt')} kind="text" compact onPress={markTipSeen} />
        </View>
      )}
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      {selectMode && (
        <SelectBar
          count={selected.size}
          onAll={() => setSelected(new Set(filtered.map((x) => x.id)))}
          onRecategorize={() => selected.size && setCatPicker({ ids: [...selected], kind: null })}
          onDelete={() => selected.size && bulkDelete()}
          onDone={exitSelect}
        />
      )}
      <SectionList
        sections={sections}
        keyExtractor={(tx) => tx.id}
        ListHeaderComponent={header}
        stickySectionHeadersEnabled
        contentContainerStyle={{ width: '100%', maxWidth: MAX_WIDTH, alignSelf: 'center', paddingHorizontal: space.lg, paddingBottom: 140 }}
        keyboardShouldPersistTaps="handled"
        initialNumToRender={16}
        windowSize={9}
        ListEmptyComponent={
          s.transactions.length === 0 ? (
            <EmptyState icon="receipt-text-outline" title={t('noTransactionsTitle')} body={t('noTransactionsBody')}>
              <Button label={t('exAddCashTitle')} icon="plus" onPress={() => setAddOpen(true)} />
            </EmptyState>
          ) : (
            <FadeIn>
              <EmptyState icon="magnify-close" title={t('exEmptyTitle')} body={t('exEmptyBody')}>
                {active && <Button label={t('clearFilters')} kind="tonal" icon="filter-remove-outline" onPress={() => setFilter({ ...ACTIVITY_DEFAULT, sort: filter.sort })} />}
                {filter.range !== 'all' && <Button label={t('ui3ShowAllTime')} kind="text" icon="calendar-blank-outline" onPress={() => patch({ range: 'all' })} />}
              </EmptyState>
            </FadeIn>
          )
        }
        renderSectionHeader={({ section }) => {
          const d = section.day == null ? null : relativeDayLabel(section.day, now, language);
          return (
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: space.md, paddingBottom: space.sm, backgroundColor: c.background, gap: space.sm }}>
              <AppText variant="caption" style={{ fontWeight: '700', letterSpacing: 0.3 }}>
                {d ? `${d.label.toUpperCase()} · ${d.date}` : t('exSortLargest').toUpperCase()}
              </AppText>
              <View style={{ flexDirection: 'row', gap: space.sm }}>
                {section.income > 0 && (
                  <AppText variant="caption" color={c.credit} style={{ fontVariant: ['tabular-nums'], fontWeight: '700' }}>
                    +{formatEtb(section.income)}
                  </AppText>
                )}
                {section.spent > 0 && (
                  <AppText variant="caption" muted style={{ fontVariant: ['tabular-nums'], fontWeight: '700' }}>
                    -{formatEtb(section.spent)}
                  </AppText>
                )}
              </View>
            </View>
          );
        }}
        renderItem={({ item }) => {
          const idx = position.get(item.id);
          const account = item.accountId ? accById.get(item.accountId) : undefined;
          const row = (
            <SwipeRow
              enabled={!selectMode}
              collapsed={collapsing.has(item.id)}
              onCollapsed={() => finishDelete(item.id)}
              reduceMotion={reduce}
              editLabel={t('exEdit')}
              deleteLabel={t('delete')}
              rightLabel={t('exRecategorize')}
              onEdit={() => {
                markTipSeen();
                openDetail(item.id);
              }}
              onDelete={() => {
                markTipSeen();
                requestDelete(item.id);
              }}
              onSwipeRight={() => {
                markTipSeen();
                setCatPicker({ ids: [item.id], kind: kindOf(item) });
              }}>
              <TransactionRow
                tx={item}
                category={catById.get(item.categoryId)}
                account={account}
                leading={<BankAvatar account={account} />}
                hint={selectMode || tipSeen ? undefined : t('exSwipe')}
                selected={selectMode ? selected.has(item.id) : undefined}
                onPress={() => (selectMode ? toggle(item.id) : openDetail(item.id))}
                onLongPress={() => (selectMode ? toggle(item.id) : setMenuId(item.id))}
              />
            </SwipeRow>
          );
          return idx != null && !reduce ? <FadeIn delay={idx * 45}>{row}</FadeIn> : row;
        }}
      />

      <UndoBar
        key={undo?.at}
        message={undo?.message ?? null}
        bottom={space.lg}
        actionLabel={t('exUndo')}
        onAction={() => {
          if (undo) actions.restoreTransactions(undo.txs);
          setUndo(null);
        }}
      />

      <RuleOfferBar
        key={ruleOffer.offer?.at}
        message={ruleOffer.message}
        actionLabel={ruleOffer.actionLabel}
        onAccept={ruleOffer.accept}
        onDismiss={ruleOffer.dismiss}
        bottom={undo ? space.lg + 64 : space.lg}
      />

      <Sheet visible={!!menuTx} onClose={() => setMenuId(null)} title={t('exQuickActions')}>
        {menuTx && (
          <View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, paddingBottom: space.sm }}>
              <CategoryIcon category={catById.get(menuTx.categoryId)} />
              <View style={{ flex: 1 }}>
                <AppText variant="label" numberOfLines={1}>
                  {menuTx.counterparty}
                </AppText>
                <AppText variant="caption" muted>
                  {categoryName(catById.get(menuTx.categoryId))}
                </AppText>
              </View>
              <AppText variant="title" color={menuTx.direction === 'credit' ? c.credit : c.text} style={{ fontVariant: ['tabular-nums'] }}>
                {formatEtb(menuTx.amount, { sign: menuTx.direction === 'credit' ? '+' : '-' })}
              </AppText>
            </View>
            <ListRow
              title={t('exOpenDetails')}
              icon="pencil-outline"
              onPress={() => {
                setMenuId(null);
                openDetail(menuTx.id);
              }}
            />
            <ListRow
              title={t('exRecategorize')}
              icon="tag-outline"
              onPress={() => {
                setMenuId(null);
                setCatPicker({ ids: [menuTx.id], kind: kindOf(menuTx) });
              }}
            />
            <ListRow
              title={menuTx.isInternalTransfer ? t('exUnmarkInternal') : t('exMarkInternal')}
              icon="swap-horizontal"
              onPress={() => {
                actions.updateTransaction(menuTx.id, { isInternalTransfer: !menuTx.isInternalTransfer });
                setMenuId(null);
                toast(t('saved'));
              }}
            />
            <ListRow
              title={t('exSelect')}
              icon="checkbox-multiple-marked-outline"
              onPress={() => {
                setSelectMode(true);
                setSelected(new Set([menuTx.id]));
                setMenuId(null);
              }}
            />
            <ListRow
              title={t('exDeleteTx')}
              icon="trash-can-outline"
              danger
              onPress={() => {
                setMenuId(null);
                requestDelete(menuTx.id);
              }}
            />
          </View>
        )}
      </Sheet>

      <Sheet visible={!!catPicker} onClose={() => setCatPicker(null)} title={t('exRecategorize')}>
        <ScrollView style={{ maxHeight: 420 }} contentContainerStyle={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
          {pickerChoices.map((cat) => (
            <Pressable
              key={cat.id}
              onPress={() => pickCategory(cat)}
              accessibilityRole="button"
              style={({ pressed }) => ({
                width: '31%',
                alignItems: 'center',
                gap: 6,
                paddingVertical: space.md,
                borderRadius: radius.lg,
                backgroundColor: pressed ? c.surfaceContainerHigh : c.surfaceContainer,
              })}>
              <CategoryIcon category={cat} size={40} />
              <AppText variant="caption" numberOfLines={1} style={{ textAlign: 'center' }}>
                {categoryName(cat)}
              </AppText>
            </Pressable>
          ))}
        </ScrollView>
      </Sheet>

      <AddCashSheet visible={addOpen} onClose={() => setAddOpen(false)} />
    </View>
  );
}

function SummaryStrip({ spent, income, count }: { spent: number; income: number; count: number }) {
  const c = useColors();
  const { t } = useT();
  const shownSpent = useCountUp(spent);
  const shownIncome = useCountUp(income);
  const total = spent + income;
  const ratio = total > 0 ? spent / total : 0;
  return (
    <View style={{ backgroundColor: c.heroBg, borderRadius: radius.xl, padding: space.lg, gap: space.md, overflow: 'hidden' }}>
      <View style={{ position: 'absolute', right: -40, top: -50, width: 160, height: 160, borderRadius: 80, backgroundColor: '#A6F2B9', opacity: 0.12 }} />
      <View style={{ position: 'absolute', right: 40, bottom: -70, width: 120, height: 120, borderRadius: 60, backgroundColor: '#D9F99D', opacity: 0.1 }} />
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: space.lg }}>
        <View style={{ flex: 1.3 }}>
          <AppText variant="caption" color="#A6F2B9" style={{ letterSpacing: 0.5 }}>
            {t('exSpent').toUpperCase()}
          </AppText>
          <AppText variant="headline" color={c.heroText} style={{ fontVariant: ['tabular-nums'] }} numberOfLines={1} adjustsFontSizeToFit>
            {formatEtb(shownSpent)}
          </AppText>
        </View>
        <View style={{ flex: 1, alignItems: 'flex-end' }}>
          <AppText variant="caption" color="#A6F2B9" style={{ letterSpacing: 0.5 }}>
            {t('exIncome').toUpperCase()}
          </AppText>
          <AppText variant="subtitle" color={c.heroText} style={{ fontVariant: ['tabular-nums'] }} numberOfLines={1} adjustsFontSizeToFit>
            +{formatEtb(shownIncome)}
          </AppText>
        </View>
      </View>
      <View style={{ height: 6, borderRadius: 3, backgroundColor: '#ffffff22', flexDirection: 'row', overflow: 'hidden' }}>
        <View style={{ flex: ratio, backgroundColor: '#D9F99D' }} />
        <View style={{ flex: 1 - ratio, backgroundColor: '#A6F2B9', opacity: 0.5 }} />
      </View>
      <AppText variant="caption" color={c.heroText} style={{ opacity: 0.75 }}>
        {t('exCount', { n: count })}
      </AppText>
    </View>
  );
}

/** Small red pill that pulses once when it appears. */
function NewSmsPill({ label, reduce }: { label: string; reduce: boolean }) {
  const c = useColors();
  const [pulse] = useState(() => new Animated.Value(reduce ? 1 : 0.6));
  useEffect(() => {
    if (reduce) return;
    Animated.spring(pulse, { toValue: 1, friction: 3, tension: 120, useNativeDriver: NATIVE }).start();
  }, [pulse, reduce]);
  return (
    <Animated.View style={{ transform: [{ scale: pulse }], flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: c.error, borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 5, marginTop: 4 }}>
      <Icon name="message-badge-outline" size={13} color="#FFFFFF" />
      <AppText variant="caption" color="#FFFFFF" style={{ fontWeight: '700' }}>
        {label}
      </AppText>
    </Animated.View>
  );
}

function SelectBar({ count, onAll, onRecategorize, onDelete, onDone }: { count: number; onAll: () => void; onRecategorize: () => void; onDelete: () => void; onDone: () => void }) {
  const c = useColors();
  const { t } = useT();
  return (
    <FadeIn style={{ zIndex: 2 }}>
      <View style={{ width: '100%', maxWidth: MAX_WIDTH, alignSelf: 'center', paddingHorizontal: space.lg, paddingTop: space.sm }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: c.primary, borderRadius: radius.lg, paddingLeft: space.md, paddingRight: 4, paddingVertical: 4 }}>
          <AppText variant="label" color={c.onPrimary} style={{ flex: 1 }}>
            {t('exSelectedN', { n: count })}
          </AppText>
          <IconButton icon="select-all" label={t('exSelectAll')} color={c.onPrimary} onPress={onAll} />
          <IconButton icon="tag-outline" label={t('exRecategorize')} color={c.onPrimary} onPress={onRecategorize} />
          <IconButton icon="trash-can-outline" label={t('delete')} color={c.onPrimary} onPress={onDelete} />
          <IconButton icon="close" label={t('exDone')} color={c.onPrimary} onPress={onDone} />
        </View>
      </View>
    </FadeIn>
  );
}

function AddCashSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const c = useColors();
  const s = useAppState();
  const { t, categoryName } = useT();
  const [amount, setAmount] = useState('');
  const [categoryId, setCategoryId] = useState('transport');
  const [note, setNote] = useState('');
  const parsed = parseEtbInput(amount);
  const choices = s.categories.filter((x) => x.kind === 'expense' && x.id !== 'internal');

  const close = () => {
    setAmount('');
    setNote('');
    onClose();
  };
  const save = () => {
    if (!parsed) return toast(t('enterAmount'));
    const cat = s.categories.find((x) => x.id === categoryId);
    actions.addCashExpense({ amount: parsed, categoryId, counterparty: note.trim() || categoryName(cat), occurredAt: Date.now() });
    toast(t('saved'));
    close();
  };
  const input = { backgroundColor: c.surfaceContainer, borderRadius: radius.md, padding: space.md, color: c.text, fontSize: 15, outlineWidth: 0 } as const;

  return (
    <Sheet visible={visible} onClose={close} title={t('exAddCashTitle')}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
        <View style={{ backgroundColor: BANK_COLORS.cash + '22', borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 4, flexDirection: 'row', gap: 4, alignItems: 'center' }}>
          <Icon name="cash" size={14} color={BANK_COLORS.cash} />
          <AppText variant="caption" color={BANK_COLORS.cash} style={{ fontWeight: '700' }}>
            {t('cash')}
          </AppText>
        </View>
        <AppText variant="caption" muted>
          {t('cashWallet')}
        </AppText>
      </View>
      <View style={{ gap: 6 }}>
        <AppText variant="caption" muted>
          {t('amount')}
        </AppText>
        <TextInput
          value={amount}
          onChangeText={setAmount}
          keyboardType="decimal-pad"
          placeholder="0.00"
          placeholderTextColor={c.outline}
          accessibilityLabel={t('amount')}
          style={[input, { fontSize: 24, fontWeight: '700', fontVariant: ['tabular-nums'] }]}
        />
      </View>
      <View style={{ gap: 6 }}>
        <AppText variant="caption" muted>
          {t('category')}
        </AppText>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm }}>
          {choices.map((cat) => (
            <AnimChip key={cat.id} label={categoryName(cat)} icon={cat.icon} iconColor={cat.color} selected={categoryId === cat.id} onPress={() => setCategoryId(cat.id)} />
          ))}
        </ScrollView>
      </View>
      <View style={{ gap: 6 }}>
        <AppText variant="caption" muted>
          {t('exNote')}
        </AppText>
        <TextInput value={note} onChangeText={setNote} placeholder={t('wherePlaceholder')} placeholderTextColor={c.textMuted} accessibilityLabel={t('exNote')} style={input} />
      </View>
      <Button label={t('exSaveCash')} icon="plus" onPress={save} disabled={!parsed} />
    </Sheet>
  );
}
