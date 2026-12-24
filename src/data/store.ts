/**
 * App state store: one immutable state object in memory, the UI reads it with `useApp`.
 * Every change is written through `persistence` (encrypted SQLite on the phone,
 * localStorage demo in the browser). Writes are queued so they never interleave.
 */
import { useSyncExternalStore } from 'react';

import type { ImportPlan } from '@/import/pipeline';

import { persistence } from './persistence';
import { findRule, isValidRuleText, ruleFitsDirection, ruleMatches } from './rules';
import { dayKey } from './selectors';
import type { AppState, Budget, Direction, ReviewItem, Rule, Santim, Sender, Settings, Transaction } from './types';

let state: AppState = persistence.initialState();
let ready = persistence.kind === 'demo';
let loading: Promise<void> | null = null;
let writes: Promise<void> = Promise.resolve();
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

function setState(update: (s: AppState) => AppState) {
  const prev = state;
  state = update(state);
  if (state === prev) return;
  const next = state;
  writes = writes.then(() => persistence.save(prev, next)).catch((e) => console.error('[store] save failed', e));
  emit();
}

/** Loads saved data once (phone). Safe to call from the UI and from the background task. */
export function ensureLoaded(): Promise<void> {
  if (ready) return Promise.resolve();
  loading ??= persistence
    .load(state)
    .then((saved) => {
      if (saved) state = saved;
      ready = true;
      emit();
    })
    .catch((e) => {
      loading = null;
      throw e;
    });
  return loading;
}

/** Resolves when every queued write has reached storage. */
export const flushWrites = () => writes;

export const useReady = () =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => ready,
    () => ready
  );

export const isStorageEncrypted = () => persistence.isEncrypted();
export const storageKind = persistence.kind;
export const storageResetReason = () => persistence.resetReason();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getState() {
  return state;
}

/** Calls `listener` after every state change (used to keep the home-screen widget in sync). */
export const onStateChange = subscribe;

/**
 * Selectors must return existing references (a slice of state, not a new object),
 * otherwise React re-renders forever. Derive totals with useMemo on top of a slice.
 */
export function useApp<T>(selector: (s: AppState) => T): T {
  return useSyncExternalStore(
    subscribe,
    () => selector(state),
    () => selector(state)
  );
}

/** The whole state object; it changes reference on every update. */
export const useAppState = () => useApp((s) => s);

export const newId = (prefix: string) => `${prefix}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

function categorize(s: AppState, counterparty: string, direction: Direction): string {
  const rule = findRule(s.rules, s.categories, counterparty, direction);
  return rule ? rule.categoryId : defaultCategoryFor(direction);
}

/** Category a transaction gets when nothing better is known (manual entries, reviews, unmarked own transfers). */
export const defaultCategoryFor = (direction: Direction) => (direction === 'credit' ? 'transfer-in' : 'other');

function removeTransactions(ids: string[]): Transaction[] {
  const set = new Set(ids);
  const removed = state.transactions.filter((t) => set.has(t.id));
  if (removed.length) setState((s) => ({ ...s, transactions: s.transactions.filter((t) => !set.has(t.id)) }));
  return removed;
}

function putBackTransactions(txs: Transaction[]) {
  setState((s) => {
    const have = new Set(s.transactions.map((t) => t.id));
    const back = txs.filter((t) => !have.has(t.id));
    return back.length ? { ...s, transactions: [...s.transactions, ...back].sort((a, b) => b.occurredAt - a.occurredAt) } : s;
  });
}

// ui3 agent — category learning helpers
/** Categories a transaction gets when nothing better is known; learning only overrides these. */
const LEARN_DEFAULTS = new Set(['other', 'transfers', 'transfer-in']);

/** True when a rule already sends `merchant` somewhere (so there is nothing to offer). */
export function hasRuleFor(rules: Rule[], merchant: string): boolean {
  const name = merchant.trim();
  return !!name && rules.some((r) => ruleMatches(r, name));
}
// end ui3 agent

export const actions = {
  updateSettings(patch: Partial<Settings>) {
    setState((s) => ({ ...s, settings: { ...s.settings, ...patch } }));
  },

  /** Sets a custom goal for the given day (default today); `null` goes back to the automatic goal. */
  setDailyGoal(amount: Santim | null, day = dayKey(Date.now())) {
    setState((s) => ({ ...s, settings: { ...s.settings, dailyGoal: amount == null ? null : { day, amount } } }));
  },

  setDemoPin(pin: string) {
    setState((s) => ({ ...s, demoPin: pin }));
  },

  toggleSender(key: string, enabled: boolean) {
    setState((s) => ({ ...s, senders: s.senders.map((x) => (x.key === key ? { ...x, enabled } : x)) }));
  },

  /** Marks transactions as accepted by the backend (or clears the mark with `at = undefined`). */
  markSynced(ids: string[], at: number | undefined) {
    const set = new Set(ids);
    setState((s) => ({ ...s, transactions: s.transactions.map((t) => (set.has(t.id) ? { ...t, syncedAt: at } : t)) }));
  },

  /** Unmarking an own transfer moves it out of "internal" into its rule or default category. */
  updateTransaction(id: string, patch: Partial<Pick<Transaction, 'categoryId' | 'note' | 'isInternalTransfer'>>) {
    setState((s) => ({
      ...s,
      transactions: s.transactions.map((t) => {
        if (t.id !== id) return t;
        const next = { ...t, ...patch };
        if (patch.isInternalTransfer === false && next.categoryId === 'internal') next.categoryId = categorize(s, next.counterparty, next.direction);
        return next;
      }),
    }));
  },

  /**
   * Edits the money fields of a manual (cash) entry. SMS-derived transactions keep the amount,
   * payee and time the bank reported, so this is a no-op for them.
   */
  editManualTransaction(id: string, patch: Partial<Pick<Transaction, 'amount' | 'counterparty' | 'occurredAt' | 'categoryId' | 'note'>>) {
    setState((s) => {
      const target = s.transactions.find((t) => t.id === id);
      if (!target || target.source === 'sms') return s;
      if (patch.amount != null && (!Number.isInteger(patch.amount) || patch.amount <= 0)) return s;
      const next = { ...target, ...patch };
      return { ...s, transactions: s.transactions.map((t) => (t.id === id ? next : t)).sort((a, b) => b.occurredAt - a.occurredAt) };
    });
  },

  /** Sets the same category on several transactions (bulk recategorise). */
  recategorizeTransactions(ids: string[], categoryId: string) {
    const set = new Set(ids);
    setState((s) => ({ ...s, transactions: s.transactions.map((t) => (set.has(t.id) ? { ...t, categoryId } : t)) }));
  },

  /**
   * Removes a transaction and returns it (for undo). Its SMS dedupe key stays in `processedKeys`,
   * so a rescan does not import a deleted SMS again.
   */
  deleteTransaction(id: string): Transaction | undefined {
    return removeTransactions([id])[0];
  },

  deleteTransactions(ids: string[]): Transaction[] {
    return removeTransactions(ids);
  },

  /** Puts deleted transactions back (undo). Ids already present are skipped. */
  restoreTransaction(tx: Transaction) {
    putBackTransactions([tx]);
  },

  restoreTransactions(txs: Transaction[]) {
    putBackTransactions(txs);
  },

  addCashExpense(input: { amount: Santim; categoryId: string; counterparty: string; occurredAt: number; note?: string }) {
    const tx: Transaction = {
      id: newId('cash'),
      accountId: null,
      direction: 'debit',
      amount: input.amount,
      counterparty: input.counterparty || 'Cash expense',
      categoryId: input.categoryId,
      occurredAt: input.occurredAt,
      note: input.note,
      isInternalTransfer: false,
      source: 'manual',
    };
    setState((s) => ({ ...s, transactions: [tx, ...s.transactions].sort((a, b) => b.occurredAt - a.occurredAt) }));
    return tx.id;
  },

  /** Turns a review item into a transaction the user confirmed by hand. */
  resolveReview(item: ReviewItem, input: { amount: Santim; direction: Direction; counterparty: string }) {
    setState((s) => {
      const account = s.accounts.find((a) => a.bank === s.senders.find((x) => x.key === item.senderKey)?.bank);
      const tx: Transaction = {
        id: newId('rv'),
        accountId: account?.id ?? null,
        direction: input.direction,
        amount: input.amount,
        counterparty: input.counterparty || item.senderLabel,
        categoryId: categorize(s, input.counterparty, input.direction),
        occurredAt: item.receivedAt,
        rawSms: item.body,
        isInternalTransfer: false,
        source: 'sms',
        dedupeKey: item.dedupeKey,
      };
      return {
        ...s,
        reviews: s.reviews.filter((r) => r.id !== item.id),
        transactions: [tx, ...s.transactions].sort((a, b) => b.occurredAt - a.occurredAt),
      };
    });
  },

  ignoreReview(id: string) {
    setState((s) => ({ ...s, reviews: s.reviews.filter((r) => r.id !== id) }));
  },

  /** Adds a rule and re-categorizes matching transactions that still have a default category. */
  addRule(contains: string, categoryId: string) {
    const rule: Rule = { id: newId('rule'), field: 'counterparty', contains: contains.trim(), categoryId };
    if (!isValidRuleText(rule.contains)) return;
    const defaults = new Set(['other', 'transfers']);
    setState((s) => ({
      ...s,
      rules: [...s.rules, rule],
      transactions: s.transactions.map((t) =>
        defaults.has(t.categoryId) && !t.isInternalTransfer && ruleFitsDirection(s.categories, categoryId, t.direction) && ruleMatches(rule, t.counterparty)
          ? { ...t, categoryId }
          : t
      ),
    }));
  },

  /** Adds a sender found automatically (a bank-looking SMS from someone not in the list yet). */
  addDetectedSender(sender: Sender) {
    setState((s) => (s.senders.some((x) => x.key === sender.key) ? s : { ...s, senders: [...s.senders, sender] }));
  },

  /** Replaces the sender list (onboarding / Settings → senders), keeping scan progress. */
  setSenders(senders: Sender[]) {
    setState((s) => {
      const old = new Map(s.senders.map((x) => [x.key, x]));
      return { ...s, senders: senders.map((x) => ({ ...x, lastScannedAt: old.get(x.key)?.lastScannedAt ?? x.lastScannedAt })) };
    });
  },

  /** Applies the result of `planImport` in one state update (one DB transaction). */
  applyImport(plan: ImportPlan) {
    setState((s) => {
      const internal = new Set(plan.internalIds);
      const accounts = new Map(s.accounts.map((a) => [a.id, a]));
      plan.accounts.forEach((a) => accounts.set(a.id, a));
      const transactions = [...plan.transactions, ...s.transactions.map((t) => (internal.has(t.id) ? { ...t, isInternalTransfer: true, categoryId: 'internal' } : t))].sort(
        (a, b) => b.occurredAt - a.occurredAt
      );
      return {
        ...s,
        transactions,
        reviews: [...plan.reviews, ...s.reviews].sort((a, b) => b.receivedAt - a.receivedAt),
        accounts: [...accounts.values()],
        processedKeys: plan.processedKeys.length ? [...s.processedKeys, ...plan.processedKeys] : s.processedKeys,
        senders: s.senders.map((x) => {
          const upTo = plan.scannedUpTo[x.key];
          return upTo && upTo > (x.lastScannedAt ?? 0) ? { ...x, lastScannedAt: upTo } : x;
        }),
      };
    });
  },

  deleteRule(id: string) {
    setState((s) => ({ ...s, rules: s.rules.filter((r) => r.id !== id) }));
  },

  // ui3 agent — category learning ("Always put {merchant} in {category}?")
  /**
   * Moves past transactions whose payee contains `contains` (whole words, case-insensitive) into `categoryId`,
   * but only those still in a default category (Other / Transfers to people / Money received) and
   * of the same kind (expense vs income) as the target. Internal transfers are left alone.
   * Returns how many transactions changed.
   */
  applyRuleToPast(contains: string, categoryId: string): number {
    const needle = contains.trim();
    if (!isValidRuleText(needle)) return 0;
    const target = state.categories.find((x) => x.id === categoryId);
    const wantCredit = target ? target.kind === 'income' : null;
    let changed = 0;
    setState((s) => {
      const transactions = s.transactions.map((t) => {
        if (t.isInternalTransfer || t.categoryId === categoryId || !LEARN_DEFAULTS.has(t.categoryId)) return t;
        if (wantCredit != null && (t.direction === 'credit') !== wantCredit) return t;
        if (!ruleMatches(needle, t.counterparty)) return t;
        changed++;
        return { ...t, categoryId };
      });
      return changed ? { ...s, transactions } : s;
    });
    return changed;
  },

  /** Saves a rule for `merchant` and re-categorises its past default-category transactions. Returns the count moved. */
  learnCategory(merchant: string, categoryId: string): number {
    const moved = actions.applyRuleToPast(merchant, categoryId);
    actions.addRule(merchant, categoryId);
    return moved;
  },
  // end ui3 agent

  upsertBudget(categoryId: string | null, limit: Santim) {
    setState((s) => {
      const existing = s.budgets.find((b) => b.categoryId === categoryId);
      const budgets: Budget[] = existing
        ? s.budgets.map((b) => (b === existing ? { ...b, limit } : b))
        : [...s.budgets, { id: newId('b'), categoryId, limit }];
      return { ...s, budgets };
    });
  },

  /**
   * Sets the overall monthly budget to `total` and replaces every category limit with `parts`
   * (from `suggestBudgetSplit`), in one state update. Existing budget ids are kept per category.
   */
  applyBudgetSplit(total: Santim, parts: { categoryId: string; limit: Santim }[]) {
    setState((s) => {
      const overall = s.budgets.find((b) => b.categoryId === null);
      const byCategory = new Map(s.budgets.filter((b) => b.categoryId !== null).map((b) => [b.categoryId, b]));
      const budgets: Budget[] = [
        overall ? { ...overall, limit: total } : { id: newId('b'), categoryId: null, limit: total },
        ...parts.filter((p) => p.limit > 0).map((p) => ({ id: byCategory.get(p.categoryId)?.id ?? newId('b'), categoryId: p.categoryId, limit: p.limit })),
      ];
      return { ...s, budgets };
    });
  },

  deleteBudget(id: string) {
    setState((s) => ({ ...s, budgets: s.budgets.filter((b) => b.id !== id) }));
  },

  // insights agent — savings goals and recurring-payment dismissals
  /** Creates a savings goal and returns its id (null when the name or target is invalid). */
  addSavingsGoal(input: { name: string; icon?: string; target: Santim; deadline?: number | null; saved?: Santim }): string | null {
    const name = input.name.trim();
    if (!name || !Number.isInteger(input.target) || input.target <= 0) return null;
    const goal: AppState['savingsGoals'][number] = {
      id: newId('sg'),
      name,
      icon: input.icon,
      target: input.target,
      saved: Math.max(0, Math.round(input.saved ?? 0)),
      deadline: input.deadline ?? null,
      createdAt: Date.now(),
    };
    setState((s) => ({ ...s, savingsGoals: [...s.savingsGoals, goal] }));
    return goal.id;
  },

  updateSavingsGoal(id: string, patch: Partial<Pick<AppState['savingsGoals'][number], 'name' | 'icon' | 'target' | 'deadline' | 'saved'>>) {
    if (patch.target != null && (!Number.isInteger(patch.target) || patch.target <= 0)) return;
    if (patch.name != null && !patch.name.trim()) return;
    setState((s) => ({
      ...s,
      savingsGoals: s.savingsGoals.map((g) =>
        g.id === id ? { ...g, ...patch, ...(patch.name != null ? { name: patch.name.trim() } : {}), ...(patch.saved != null ? { saved: Math.max(0, Math.round(patch.saved)) } : {}) } : g
      ),
    }));
  },

  /**
   * Adds `amount` santim to a goal (negative takes money out; saved never drops below 0).
   * Returns the goal after the change, or undefined when the goal does not exist.
   */
  addToSavings(id: string, amount: Santim): AppState['savingsGoals'][number] | undefined {
    if (!Number.isFinite(amount) || amount === 0) return state.savingsGoals.find((g) => g.id === id);
    setState((s) => ({
      ...s,
      savingsGoals: s.savingsGoals.map((g) => (g.id === id ? { ...g, saved: Math.max(0, g.saved + Math.round(amount)) } : g)),
    }));
    return state.savingsGoals.find((g) => g.id === id);
  },

  /** Removes a goal and returns it (for undo with `restoreSavingsGoal`). */
  deleteSavingsGoal(id: string): AppState['savingsGoals'][number] | undefined {
    const goal = state.savingsGoals.find((g) => g.id === id);
    if (goal) setState((s) => ({ ...s, savingsGoals: s.savingsGoals.filter((g) => g.id !== id) }));
    return goal;
  },

  restoreSavingsGoal(goal: AppState['savingsGoals'][number]) {
    setState((s) => (s.savingsGoals.some((g) => g.id === goal.id) ? s : { ...s, savingsGoals: [...s.savingsGoals, goal].sort((a, b) => a.createdAt - b.createdAt) }));
  },

  /** Marks a detected recurring payment as "not recurring" (stored in settings.tipsSeen as `rec:<key>`). */
  dismissRecurring(key: string) {
    const tag = `rec:${key}`;
    setState((s) => (s.settings.tipsSeen.includes(tag) ? s : { ...s, settings: { ...s.settings, tipsSeen: [...s.settings.tipsSeen, tag] } }));
  },

  /** Undo for `dismissRecurring`; with no keys, brings back every dismissed payment. */
  restoreRecurring(keys?: string[]) {
    const drop = (x: string) => x.startsWith('rec:') && (!keys || keys.includes(x.slice(4)));
    setState((s) => (s.settings.tipsSeen.some(drop) ? { ...s, settings: { ...s.settings, tipsSeen: s.settings.tipsSeen.filter((x) => !drop(x)) } } : s));
  },
  // end insights agent

  completeOnboarding() {
    setState((s) => ({ ...s, settings: { ...s.settings, onboarded: true } }));
  },

  /** Deletes all saved data and returns to onboarding (browser demo: fresh demo data). */
  async wipeAllData() {
    await writes;
    const fresh = await persistence.wipe();
    state = fresh; // bypass setState: storage is already empty
    emit();
  },
};
