import { router, type Href } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { AppState as RNAppState, Linking, Switch, View } from 'react-native';

import { formatEtb } from '@/data/money';
import { dailyBudget } from '@/data/selectors';
import { actions, getState, isStorageEncrypted, storageKind, useApp } from '@/data/store';
import { reconcile, syncWatchedSenders } from '@/import/reconcile';
import type { LockTimeout } from '@/data/types';
import { lockNow } from '@/features/lock';
import { useToday } from '@/data/useToday';
import { useT } from '@/i18n';
import {
  cancelAllNotifications,
  ensureNotificationSetup,
  getNotificationPermission,
  notificationsSupported,
  requestNotificationPermission,
  sendTestNotification,
  type NotificationPermission,
  type TestNotificationKind,
} from '@/notify/schedule';
import { accents, space, useColors } from '@/theme';
import { Screen, Sheet, toast } from '@/ui/layout';
import { PIN_LENGTH, PinDots, PinPad } from '@/ui/pinpad';
import { AppText, Button, Divider, Group, ListRow, Segmented, SwitchRow } from '@/ui/primitives';

function ChangePinSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { t } = useT();
  const [first, setFirst] = useState<string | null>(null);
  const [pin, setPin] = useState('');
  const [error, setError] = useState(false);

  const reset = () => {
    setFirst(null);
    setPin('');
    setError(false);
  };

  const onDigit = (d: string) => {
    const next = (pin + d).slice(0, PIN_LENGTH);
    setPin(next);
    setError(false);
    if (next.length < PIN_LENGTH) return;
    if (!first) {
      setFirst(next);
      setTimeout(() => setPin(''), 120);
    } else if (next === first) {
      actions.setDemoPin(next);
      toast(t('saved'));
      reset();
      onClose();
    } else {
      setError(true);
      setFirst(null);
      setTimeout(() => setPin(''), 300);
    }
  };

  return (
    <Sheet
      visible={visible}
      onClose={() => {
        reset();
        onClose();
      }}
      title={t('changePin')}>
      <AppText muted style={{ textAlign: 'center' }}>
        {error ? t('pinMismatch') : first ? t('confirmPin') : t('createPin')}
      </AppText>
      <PinDots length={pin.length} error={error} />
      <PinPad onDigit={onDigit} onDelete={() => setPin((p) => p.slice(0, -1))} />
    </Sheet>
  );
}

export default function SettingsScreen() {
  const c = useColors();
  const { t } = useT();
  const settings = useApp((s) => s.settings);
  const senders = useApp((s) => s.senders);
  const [sheet, setSheet] = useState<'pin' | 'senders' | 'wipe' | null>(null);
  const [batteryOpen, setBatteryOpen] = useState(false);
  const [testOpen, setTestOpen] = useState(false);
  const enabled = senders.filter((x) => x.enabled);

  // Today's goal for the "Daily goal" row (recomputed when the data behind it changes).
  const budgets = useApp((s) => s.budgets);
  const transactions = useApp((s) => s.transactions);
  const todayKey = useToday();
  // eslint-disable-next-line react-hooks/exhaustive-deps -- todayKey: recompute after midnight
  const goal = useMemo(() => dailyBudget({ ...getState(), budgets, transactions, settings }), [budgets, transactions, settings, todayKey]);

  // Notification permission; re-checked when coming back from the system settings.
  const [permission, setPermission] = useState<NotificationPermission | null>(null);
  const refreshPermission = useCallback(() => {
    getNotificationPermission().then(setPermission);
  }, []);
  useEffect(() => {
    refreshPermission();
    const sub = RNAppState.addEventListener('change', (s) => s === 'active' && refreshPermission());
    return () => sub.remove();
  }, [refreshPermission]);
  const anyNotification = settings.morningReminder || settings.eveningSummary || settings.weeklyReport || settings.budgetAlerts;
  const blocked = notificationsSupported && anyNotification && permission === 'denied';

  /** Saves a notification switch; turning one on asks for the permission if still needed. */
  const toggleNotification = async (patch: Partial<typeof settings>, on: boolean) => {
    actions.updateSettings(patch);
    if (!on || !notificationsSupported) return;
    await ensureNotificationSetup(settings.language);
    await requestNotificationPermission();
    refreshPermission();
  };

  const sendTest = async (kind: TestNotificationKind) => {
    if (!notificationsSupported) return toast(t('notifUnsupported'));
    await ensureNotificationSetup(settings.language);
    if (permission !== 'granted') await requestNotificationPermission();
    const sent = await sendTestNotification(getState(), kind);
    refreshPermission();
    toast(sent ? t('notifTestSent') : t('notifBlocked'));
  };
  const testKinds: { kind: TestNotificationKind; label: string; icon: 'weather-sunny' | 'weather-night' | 'calendar-week' | 'alert-circle-outline' }[] = [
    { kind: 'morning', label: t('notifTestMorning'), icon: 'weather-sunny' },
    { kind: 'evening', label: t('notifTestEvening'), icon: 'weather-night' },
    { kind: 'weekly', label: t('notifTestWeekly'), icon: 'calendar-week' },
    { kind: 'alert', label: t('notifTestAlert'), icon: 'alert-circle-outline' },
  ];

  return (
    <Screen>
      <Group title={t('languageAppearance')}>
        <View style={{ padding: space.lg, gap: space.sm }}>
          <AppText variant="label">{t('appLanguage')}</AppText>
          <Segmented
            value={settings.language}
            onChange={(language) => actions.updateSettings({ language })}
            options={[
              { value: 'en', label: 'English' },
              { value: 'am', label: 'አማርኛ' },
            ]}
          />
        </View>
        <Divider />
        <ListRow
          title={t('themeColours')}
          subtitle={`${t(({ system: 'themeSystem', light: 'themeLight', dark: 'themeDark', amoled: 'themeAmoled' } as const)[settings.theme] ?? 'themeSystem')} · ${(accents[settings.accent] ?? accents.forest).name}`}
          icon="palette-outline"
          onPress={() => router.push('/theme')}
        />
      </Group>

      <Group title={t('securityLock')}>
        <View style={{ padding: space.lg, gap: space.sm }}>
          <AppText variant="label">{t('autoLock')}</AppText>
          <Segmented<LockTimeout>
            value={settings.lockTimeoutSec}
            onChange={(lockTimeoutSec) => actions.updateSettings({ lockTimeoutSec })}
            options={[
              { value: 0, label: t('now') },
              { value: 30, label: '30s' },
              { value: 60, label: '1 min' },
              { value: 300, label: '5 min' },
            ]}
          />
        </View>
        <Divider />
        <ListRow title={t('changePin')} icon="form-textbox-password" onPress={() => setSheet('pin')} />
        <Divider />
        <SwitchRow title={t('fingerprintUnlock')} icon="fingerprint" value={settings.biometrics} onValueChange={(biometrics) => actions.updateSettings({ biometrics })} />
        <Divider />
        <ListRow
          title={t('lockNow')}
          icon="lock-outline"
          onPress={() => {
            router.back();
            lockNow();
          }}
        />
      </Group>

      <Group title={t('notifGoalGroup')}>
        <ListRow
          title={goal ? `${t('notifTodaysGoal')} · ${formatEtb(goal.allowance)}` : t('notifTodaysGoal')}
          subtitle={!goal ? t('notifGoalNone') : goal.custom ? t('notifGoalCustom') : t('notifGoalAuto')}
          icon="flag-checkered"
          onPress={() => router.push('/budgets?goal=1')}
        />
        {goal?.custom && (
          <>
            <Divider />
            <ListRow
              title={t('notifGoalReset')}
              icon="restore"
              onPress={() => {
                actions.setDailyGoal(null);
                toast(t('notifGoalResetDone'));
              }}
            />
          </>
        )}
      </Group>

      <Group title={t('notifGroup')}>
        <SwitchRow
          title={t('notifMorning')}
          subtitle={t('notifMorningHint')}
          icon="bell-ring-outline"
          value={settings.morningReminder}
          onValueChange={(morningReminder) => toggleNotification({ morningReminder }, morningReminder)}
        />
        {settings.morningReminder && (
          <>
            <Divider />
            <View style={{ padding: space.lg, gap: space.sm }}>
              <AppText variant="label">{t('notifTime')}</AppText>
              <Segmented
                value={settings.reminderHour}
                onChange={(reminderHour) => actions.updateSettings({ reminderHour })}
                options={[6, 7, 8, 9, 10].map((h) => ({ value: h, label: `${h}:00` }))}
              />
            </View>
          </>
        )}
        <Divider />
        <SwitchRow
          title={t('notifEvening')}
          subtitle={t('notifEveningHint')}
          icon="weather-night"
          value={settings.eveningSummary}
          onValueChange={(eveningSummary) => toggleNotification({ eveningSummary }, eveningSummary)}
        />
        {settings.eveningSummary && (
          <>
            <Divider />
            <View style={{ padding: space.lg, gap: space.sm }}>
              <AppText variant="label">{t('notifEveningTime')}</AppText>
              <Segmented
                value={settings.eveningHour}
                onChange={(eveningHour) => actions.updateSettings({ eveningHour })}
                options={[18, 19, 20, 21, 22].map((h) => ({ value: h, label: `${h}:00` }))}
              />
            </View>
          </>
        )}
        <Divider />
        <SwitchRow
          title={t('notifWeekly')}
          subtitle={t('notifWeeklyHint')}
          icon="calendar-week"
          value={settings.weeklyReport}
          onValueChange={(weeklyReport) => toggleNotification({ weeklyReport }, weeklyReport)}
        />
        <Divider />
        <SwitchRow
          title={t('notifBudgetAlerts')}
          subtitle={t('notifBudgetAlertsHint')}
          icon="alert-circle-outline"
          value={settings.budgetAlerts}
          onValueChange={(budgetAlerts) => toggleNotification({ budgetAlerts }, budgetAlerts)}
        />
        <Divider />
        <ListRow title={t('notifTest')} subtitle={t('notifTestPickHint')} icon="bell-outline" onPress={() => setTestOpen(!testOpen)} right={<View />} />
        {testOpen && (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, paddingHorizontal: space.lg, paddingBottom: space.md }}>
            {testKinds.map((k) => (
              <Button key={k.kind} label={k.label} icon={k.icon} kind="outline" onPress={() => sendTest(k.kind)} />
            ))}
          </View>
        )}
        {!notificationsSupported && (
          <AppText variant="caption" muted style={{ paddingHorizontal: space.lg, paddingBottom: space.md }}>
            {t('notifUnsupported')}
          </AppText>
        )}
        {blocked && (
          <>
            <Divider />
            <View style={{ padding: space.lg, gap: space.sm }}>
              <AppText variant="caption" style={{ color: c.error }}>
                {t('notifBlocked')}
              </AppText>
              <Button label={t('notifOpenSettings')} icon="cog-outline" kind="outline" onPress={() => Linking.openSettings()} />
            </View>
          </>
        )}
      </Group>

      <Group title={t('notifWidgetGroup')}>
        <SwitchRow
          title={t('notifHideWidget')}
          subtitle={t('notifHideWidgetHint')}
          icon="eye-off-outline"
          value={settings.hideWidgetSpending}
          onValueChange={(hideWidgetSpending) => actions.updateSettings({ hideWidgetSpending })}
        />
        <Divider />
        <ListRow title={t('widgets')} subtitle={t('widgetsHint')} icon="widgets-outline" onPress={() => router.push('/widgets')} />
      </Group>

      <Group title={t('planningGroup')}>
        <ListRow title={t('billsTitle')} subtitle={t('billsHint')} icon="receipt-text-outline" onPress={() => router.push('/bills' as Href)} />
        <Divider />
        <ListRow title={t('savingsTitle')} subtitle={t('savingsHint')} icon="piggy-bank-outline" onPress={() => router.push('/savings' as Href)} />
        <Divider />
        <ListRow title={t('planningTitle')} subtitle={t('planningHint')} icon="calendar-month-outline" onPress={() => router.push('/planning' as Href)} />
      </Group>

      <Group title={t('smsRules')}>
        <ListRow title={t('selectedSenders')} subtitle={enabled.map((x) => x.address).join(', ')} icon="message-text-outline" onPress={() => setSheet('senders')} />
        <Divider />
        <ListRow title={t('categoriesRules')} icon="shape-outline" onPress={() => router.push('/categories')} />
        <Divider />
        <ListRow
          title={t('rescanInbox')}
          subtitle={t('rescanHint')}
          icon="refresh"
          onPress={async () => {
            const stats = await reconcile({ full: true });
            toast(stats ? t('rescanResult', stats) : t('webOnlyNote'));
          }}
        />
        <Divider />
        <ListRow title={t('batteryHelp')} icon="battery-heart-variant" onPress={() => setBatteryOpen(!batteryOpen)} right={<View />} />
        {batteryOpen && (
          <AppText variant="caption" muted style={{ paddingHorizontal: space.lg, paddingBottom: space.md }}>
            {t('batteryHelpText')}
          </AppText>
        )}
        <Divider />
        <ListRow title="SMS test (developer)" subtitle="Phase 1 native SMS check" icon="bug-outline" onPress={() => router.push('/sms-test')} />
      </Group>

      <Group title={t('dangerZone')}>
        <ListRow title={t('wipeData')} icon="delete-forever-outline" danger onPress={() => setSheet('wipe')} />
      </Group>

      <AppText variant="caption" muted style={{ textAlign: 'center', marginTop: space.xl }}>
        Birr Tracker 1.0.0 · {storageKind === 'demo' ? t('demoStorage') : isStorageEncrypted() ? t('encryptedDb') : t('notEncryptedDb')}
      </AppText>

      <ChangePinSheet visible={sheet === 'pin'} onClose={() => setSheet(null)} />

      <Sheet visible={sheet === 'senders'} onClose={() => setSheet(null)} title={t('selectedSenders')}>
        {senders.map((x) => (
          <View key={x.key} style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: 6 }}>
            <View style={{ flex: 1 }}>
              <AppText variant="label">{x.name}</AppText>
              <AppText variant="mono" muted>
                {x.address} · {t('smsFound', { n: x.count })}
              </AppText>
            </View>
            <Switch value={x.enabled} onValueChange={(v) => {
                actions.toggleSender(x.key, v);
                syncWatchedSenders();
              }} trackColor={{ true: c.primary, false: c.outlineVariant }} thumbColor={c.surfaceBright} accessibilityLabel={x.name} />
          </View>
        ))}
      </Sheet>

      <Sheet visible={sheet === 'wipe'} onClose={() => setSheet(null)} title={t('wipeData')}>
        <AppText>{t('wipeConfirm')}</AppText>
        <View style={{ flexDirection: 'row', gap: space.sm }}>
          <Button label={t('cancel')} kind="outline" style={{ flex: 1 }} onPress={() => setSheet(null)} />
          <Button
            label={t('wipeConfirmButton')}
            kind="danger"
            style={{ flex: 1.4 }}
            onPress={() => {
              setSheet(null);
              // Pending notifications would still show old amounts; the native side would keep
              // watching the old senders. Clear both along with the data.
              void cancelAllNotifications();
              void actions.wipeAllData().then(syncWatchedSenders);
            }}
          />
        </View>
      </Sheet>
    </Screen>
  );
}
