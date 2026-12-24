/**
 * Building blocks for the expense manager (Activity tab): swipeable rows, animated filter chips,
 * bank avatars and the undo snackbar. Built on RN Animated + PanResponder so they run the same on
 * Android and in the browser demo (no gesture-handler root view needed).
 */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Animated, Easing, PanResponder, Platform, Pressable, View, type LayoutChangeEvent } from 'react-native';

import { actions, getState, hasRuleFor } from '@/data/store';
import type { Account, BankKey, Rule, Transaction } from '@/data/types';
import { useT } from '@/i18n';
import { isFallbackName } from '@/import/pipeline';
import { BANK_LIST, OTHER_BANK } from '@/parsing/banks';
import { radius, space, useColors } from '@/theme';

import { toast } from './layout';
import { AppText, Icon, type IconName } from './primitives';

const NATIVE = Platform.OS !== 'web';

/** True when the OS asks for reduced motion (updates live). */
export function useReduceMotion() {
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((v) => alive && setReduce(v))
      .catch(() => undefined);
    const sub = AccessibilityInfo.addEventListener?.('reduceMotionChanged', setReduce);
    return () => {
      alive = false;
      sub?.remove();
    };
  }, []);
  return reduce;
}

// Colours and initials come from the bank registry (src/parsing/banks.ts).
export const BANK_COLORS = {
  ...Object.fromEntries(BANK_LIST.map(([k, b]) => [k, b.color])),
  other: OTHER_BANK.color,
  cash: '#D97706',
} as Record<BankKey | 'cash', string>;

const BANK_SHORT = { ...Object.fromEntries(BANK_LIST.map(([k, b]) => [k, b.initials])), other: OTHER_BANK.initials } as Record<BankKey, string>;

/** Circular avatar for a bank/wallet account (or cash when `account` is undefined). */
export function BankAvatar({ account, size = 40 }: { account?: Account; size?: number }) {
  const color = account ? BANK_COLORS[account.bank] : BANK_COLORS.cash;
  const text = account ? BANK_SHORT[account.bank] : '';
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: color + '1F', alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: color + '55' }}>
      {account ? (
        <AppText variant="label" color={color} style={{ fontSize: text.length > 2 ? size * 0.28 : size * 0.36, fontWeight: '800', letterSpacing: -0.3 }}>
          {text}
        </AppText>
      ) : (
        <Icon name="cash" size={size * 0.5} color={color} />
      )}
    </View>
  );
}

/** Filter chip with a springy selection pop, optional coloured dot or icon. */
export function AnimChip({
  label,
  selected,
  onPress,
  dot,
  icon,
  iconColor,
  reduceMotion,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
  dot?: string;
  icon?: IconName | string;
  iconColor?: string;
  reduceMotion?: boolean;
}) {
  const c = useColors();
  const [scale] = useState(() => new Animated.Value(1));
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (reduceMotion || !selected) return;
    scale.setValue(0.86);
    Animated.spring(scale, { toValue: 1, friction: 4, tension: 180, useNativeDriver: NATIVE }).start();
  }, [selected, reduceMotion, scale]);
  const fg = selected ? c.onPrimary : c.text;
  return (
    <Animated.View style={{ transform: [{ scale }] }}>
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityState={{ selected }}
        style={({ pressed }) => ({
          flexDirection: 'row',
          alignItems: 'center',
          gap: 6,
          paddingVertical: 8,
          paddingHorizontal: 14,
          borderRadius: radius.pill,
          backgroundColor: selected ? c.primary : c.surfaceBright,
          borderWidth: 1,
          borderColor: selected ? c.primary : c.outlineVariant,
          opacity: pressed ? 0.85 : 1,
        })}>
        {dot && <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: dot, borderWidth: selected ? 1 : 0, borderColor: c.onPrimary }} />}
        {icon && <Icon name={icon} size={15} color={selected ? fg : (iconColor ?? c.textMuted)} />}
        <AppText variant="caption" color={fg} style={{ fontSize: 13, fontWeight: selected ? '700' : '500' }}>
          {label}
        </AppText>
      </Pressable>
    </Animated.View>
  );
}

const ACTIONS_W = 128;

type SwipeHandlers = { onEdit: () => void; onDelete: () => void; onSwipeRight: () => void };

type SwipeProps = SwipeHandlers & { onCollapsed: () => void; enabled: boolean; reduceMotion: boolean };

/** Holds the PanResponder and the latest props it reads (updated from an effect, read in handlers). */
class SwipeController {
  props: SwipeProps = { onEdit: () => {}, onDelete: () => {}, onSwipeRight: () => {}, onCollapsed: () => {}, enabled: false, reduceMotion: false };
  width = 360;
  private base = 0;
  private pos = 0;
  private lastSide = 0;
  readonly pan;

  constructor(
    private x: Animated.Value,
    private setOpen: (v: boolean) => void,
    private setSide: (v: -1 | 0 | 1) => void
  ) {
    this.pan = PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => this.props.enabled && Math.abs(g.dx) > 10 && Math.abs(g.dx) > Math.abs(g.dy) * 1.6,
      onMoveShouldSetPanResponderCapture: (_, g) => this.props.enabled && Math.abs(g.dx) > 14 && Math.abs(g.dx) > Math.abs(g.dy) * 2,
      onPanResponderGrant: () => {
        this.base = this.pos;
        this.x.stopAnimation();
      },
      onPanResponderMove: (_, g) => {
        const next = Math.max(-this.width, Math.min(110, this.base + g.dx));
        this.x.setValue(next);
        this.track(next);
      },
      onPanResponderTerminationRequest: () => false,
      onPanResponderRelease: (_, g) => {
        const w = this.width;
        const end = this.base + g.dx + g.vx * 60;
        if (end < -Math.max(ACTIONS_W * 1.9, w * 0.55)) this.settle(-w, () => this.props.onDelete());
        else if (end < -ACTIONS_W / 2) this.settle(-ACTIONS_W);
        else if (end > 80) {
          this.settle(0);
          this.props.onSwipeRight();
        } else this.settle(0);
      },
      onPanResponderTerminate: () => this.settle(0),
    });
  }

  setWidth(w: number) {
    this.width = w;
  }

  update(props: SwipeProps) {
    this.props = props;
  }

  close = () => this.settle(0);

  private track(v: number) {
    const sd = v < -4 ? -1 : v > 4 ? 1 : 0;
    if (sd !== this.lastSide) {
      this.lastSide = sd;
      this.setSide(sd);
    }
  }

  private settle(to: number, then?: () => void) {
    this.pos = to;
    this.setOpen(to !== 0);
    if (this.props.reduceMotion) {
      this.x.setValue(to);
      this.track(to);
      then?.();
      return;
    }
    Animated.spring(this.x, { toValue: to, useNativeDriver: NATIVE, friction: 8, tension: 90 }).start(() => {
      this.track(to);
      then?.();
    });
  }
}

/**
 * Row that swipes left to reveal Edit / Delete (a long swipe deletes straight away) and swipes
 * right to recategorise. `collapsed` animates the row's height to zero (used before deleting).
 */
export function SwipeRow({
  children,
  enabled,
  collapsed,
  onCollapsed,
  reduceMotion,
  editLabel,
  deleteLabel,
  rightLabel,
  ...handlers
}: SwipeHandlers & {
  children: ReactNode;
  enabled: boolean;
  collapsed: boolean;
  onCollapsed: () => void;
  reduceMotion: boolean;
  editLabel: string;
  deleteLabel: string;
  rightLabel: string;
}) {
  const c = useColors();
  const [x] = useState(() => new Animated.Value(0));
  const [h] = useState(() => new Animated.Value(1));
  const [height, setHeight] = useState<number | null>(null);
  const [open, setOpen] = useState(false);
  const [side, setSide] = useState<-1 | 0 | 1>(0);
  const [ctl] = useState(() => new SwipeController(x, setOpen, setSide));
  useEffect(() => {
    ctl.update({ ...handlers, onCollapsed, enabled, reduceMotion });
  });
  const responder = { close: ctl.close, pan: ctl.pan };

  useEffect(() => {
    if (!collapsed) return;
    if (reduceMotion || height == null) {
      ctl.props.onCollapsed();
      return;
    }
    Animated.timing(h, { toValue: 0, duration: 220, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start(() => ctl.props.onCollapsed());
    // height is read once when collapsing starts
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [collapsed]);

  const onLayout = (e: LayoutChangeEvent) => {
    const { height: hh, width } = e.nativeEvent.layout;
    ctl.setWidth(width);
    if (!collapsed) setHeight(hh);
  };

  const actionBtn = (icon: IconName, color: string, label: string, onPress: () => void) => (
    <Pressable
      onPress={() => {
        responder.close();
        onPress();
      }}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => ({ width: 48, height: 48, borderRadius: 24, backgroundColor: color, alignItems: 'center', justifyContent: 'center', transform: [{ scale: pressed ? 0.9 : 1 }] })}>
      <Icon name={icon} size={22} color="#FFFFFF" />
    </Pressable>
  );

  const showLeft = side < 0 || open;
  const showRight = side > 0;
  return (
    <Animated.View
      onLayout={onLayout}
      style={
        collapsed && height != null
          ? { height: h.interpolate({ inputRange: [0, 1], outputRange: [0, height] }), opacity: h, overflow: 'hidden' }
          : undefined
      }>
      <View style={{ marginBottom: space.sm }}>
        {showLeft && (
          <View style={{ position: 'absolute', top: 0, bottom: 0, right: 0, width: ACTIONS_W, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-evenly' }}>
            {actionBtn('pencil', '#1E7A3E', editLabel, handlers.onEdit)}
            {actionBtn('trash-can-outline', c.error, deleteLabel, handlers.onDelete)}
          </View>
        )}
        {showRight && (
          <View style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, borderRadius: radius.md, backgroundColor: c.secondaryContainer, flexDirection: 'row', alignItems: 'center', paddingLeft: space.lg, gap: 6 }}>
            <Icon name="tag-outline" size={20} color={c.onSecondaryContainer} />
            <AppText variant="caption" color={c.onSecondaryContainer}>
              {rightLabel}
            </AppText>
          </View>
        )}
        <Animated.View style={{ transform: [{ translateX: x }] }} {...responder.pan.panHandlers}>
          {children}
          {open && (
            <Pressable
              style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}
              onPress={responder.close}
              accessibilityLabel="Close actions"
            />
          )}
        </Animated.View>
      </View>
    </Animated.View>
  );
}

/** Bottom snackbar with an Undo button. Shown while `message` is set. */
export function UndoBar({ message, actionLabel, onAction, bottom = 88 }: { message: string | null; actionLabel: string; onAction: () => void; bottom?: number }) {
  const c = useColors();
  const [y] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (!message) return;
    y.setValue(0);
    Animated.spring(y, { toValue: 1, friction: 7, tension: 80, useNativeDriver: NATIVE }).start();
  }, [message, y]);
  if (!message) return null;
  return (
    <Animated.View
      accessibilityLiveRegion="polite"
      style={{
        position: 'absolute',
        left: space.lg,
        right: space.lg,
        bottom,
        alignItems: 'center',
        opacity: y,
        transform: [{ translateY: y.interpolate({ inputRange: [0, 1], outputRange: [40, 0] }) }],
      }}>
      <View
        style={{
          width: '100%',
          maxWidth: 440,
          flexDirection: 'row',
          alignItems: 'center',
          backgroundColor: c.text,
          borderRadius: radius.lg,
          paddingLeft: space.lg,
          paddingRight: space.sm,
          paddingVertical: space.sm,
          gap: space.md,
          boxShadow: '0 6px 20px rgba(0,0,0,0.25)',
        }}>
        <Icon name="trash-can-outline" size={18} color={c.background} />
        <AppText variant="label" color={c.background} style={{ flex: 1 }} numberOfLines={1}>
          {message}
        </AppText>
        <Pressable onPress={onAction} accessibilityRole="button" style={({ pressed }) => ({ paddingHorizontal: space.md, paddingVertical: 8, borderRadius: radius.pill, backgroundColor: pressed ? '#ffffff22' : 'transparent' })}>
          <AppText variant="label" color="#A6F2B9" style={{ fontWeight: '800' }}>
            {actionLabel}
          </AppText>
        </Pressable>
      </View>
    </Animated.View>
  );
}

/**
 * Payees worth offering a rule for after `txs` were recategorised: distinct (case-insensitive) SMS
 * payees that are not internal transfers, not app-generated fallback names, and that no rule covers yet.
 */
export function ruleOfferMerchants(txs: Transaction[], rules: Rule[]): string[] {
  const seen = new Map<string, string>();
  for (const tx of txs) {
    const name = tx.counterparty.trim();
    if (tx.source !== 'sms' || tx.isInternalTransfer || !name || isFallbackName(name)) continue;
    if (hasRuleFor(rules, name)) continue;
    if (!seen.has(name.toLowerCase())) seen.set(name.toLowerCase(), name);
  }
  return [...seen.values()];
}

export type RuleOffer = { merchants: string[]; categoryId: string; at: number };

const OFFER_MS = 7000;

/**
 * "Always put {merchant} in {category}?" after a recategorise. `propose` decides whether there is
 * anything to offer; `accept` saves the rule(s) and moves matching past default-category rows.
 */
export function useRuleOffer() {
  const { t, categoryName } = useT();
  const [offer, setOffer] = useState<RuleOffer | null>(null);
  useEffect(() => {
    if (!offer) return;
    const timer = setTimeout(() => setOffer(null), OFFER_MS);
    return () => clearTimeout(timer);
  }, [offer]);

  const propose = (txs: Transaction[], categoryId: string) => {
    if (categoryId === 'internal') return;
    const merchants = ruleOfferMerchants(txs, getState().rules);
    if (!merchants.length) return;
    setOffer((prev) => ({ merchants, categoryId, at: (prev?.at ?? 0) + 1 }));
  };

  const category = offer ? categoryName(getState().categories.find((x) => x.id === offer.categoryId)) : '';

  const accept = () => {
    if (!offer) return;
    const moved = offer.merchants.reduce((n, m) => n + actions.learnCategory(m, offer.categoryId), 0);
    toast(moved > 0 ? t('ui3RuleLearnedPast', { category, n: moved }) : t('ui3RuleLearned', { category }));
    setOffer(null);
  };

  const message = !offer
    ? null
    : offer.merchants.length === 1
      ? t('ui3RuleOfferOne', { merchant: offer.merchants[0], category })
      : t('ui3RuleOfferMany', { n: offer.merchants.length, category });

  return { offer, message, propose, accept, dismiss: () => setOffer(null), actionLabel: t('ui3RuleOfferYes') };
}

/** Snackbar asking to learn a category for a payee: slides up, with an accept and a close button. */
export function RuleOfferBar({
  message,
  actionLabel,
  onAccept,
  onDismiss,
  bottom = 88,
}: {
  message: string | null;
  actionLabel: string;
  onAccept: () => void;
  onDismiss: () => void;
  bottom?: number;
}) {
  const c = useColors();
  const [y] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (!message) return;
    y.setValue(0);
    Animated.spring(y, { toValue: 1, friction: 7, tension: 80, useNativeDriver: NATIVE }).start();
  }, [message, y]);
  if (!message) return null;
  return (
    <Animated.View
      accessibilityLiveRegion="polite"
      style={{
        position: 'absolute',
        left: space.lg,
        right: space.lg,
        bottom,
        alignItems: 'center',
        opacity: y,
        transform: [{ translateY: y.interpolate({ inputRange: [0, 1], outputRange: [40, 0] }) }],
      }}>
      <View
        style={{
          width: '100%',
          maxWidth: 440,
          flexDirection: 'row',
          alignItems: 'center',
          backgroundColor: c.heroBg,
          borderRadius: radius.lg,
          paddingLeft: space.md,
          paddingRight: 4,
          paddingVertical: 6,
          gap: space.sm,
          boxShadow: '0 6px 20px rgba(0,0,0,0.25)',
        }}>
        <Icon name="auto-fix" size={18} color={c.accentPop} />
        <AppText variant="label" color={c.heroText} style={{ flex: 1 }} numberOfLines={2}>
          {message}
        </AppText>
        <Pressable
          onPress={onAccept}
          accessibilityRole="button"
          accessibilityLabel={`${actionLabel}: ${message}`}
          style={({ pressed }) => ({ paddingHorizontal: space.md, minHeight: 40, justifyContent: 'center', borderRadius: radius.pill, backgroundColor: c.accentPop, opacity: pressed ? 0.85 : 1 })}>
          <AppText variant="label" color={c.onAccentPop} style={{ fontWeight: '800' }}>
            {actionLabel}
          </AppText>
        </Pressable>
        <Pressable onPress={onDismiss} accessibilityRole="button" accessibilityLabel="Dismiss" hitSlop={6} style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="close" size={18} color={c.heroText} />
        </Pressable>
      </View>
    </Animated.View>
  );
}
