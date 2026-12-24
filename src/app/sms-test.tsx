/**
 * Phase 1 spike screen: proves SMS permissions, the sender picker, inbox reading,
 * and the background receiver -> headless task path on a real phone.
 * Replaced by onboarding and the real Home screen in Phase 4.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';

import { useColors } from '@/theme';
import { onSmsImported } from '@/import/events';
import { hasSmsPermissions, requestSmsPermissions } from '@/sms/permissions';
import { isSmsAvailable, Sms, type RawSms, type SenderSummary } from '@modules/sms';

type LogEntry = { time: number; stage: string; address: string };

function parseLog(lines: string[]): LogEntry[] {
  return lines
    .map((line) => {
      const [time, stage, ...rest] = line.split('|');
      return { time: Number(time), stage, address: rest.join('|') };
    })
    .reverse();
}

export default function SmsSpikeScreen() {
  const c = useColors();
  const theme = { background: c.background, backgroundSelected: c.surfaceContainerHigh, backgroundElement: c.surfaceContainer, text: c.text, textSecondary: c.textMuted };
  const [permission, setPermission] = useState<'unknown' | 'granted' | 'denied' | 'blocked'>('unknown');
  const [senders, setSenders] = useState<SenderSummary[]>([]);
  const [watched, setWatched] = useState<Set<string>>(() => new Set(isSmsAvailable ? Sms.getWatchedSenders() : []));
  const [history, setHistory] = useState<RawSms[] | null>(null);
  const [log, setLog] = useState<LogEntry[]>(() => (isSmsAvailable ? parseLog(Sms.debugLog.get()) : []));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refreshLog = useCallback(() => {
    if (isSmsAvailable) setLog(parseLog(Sms.debugLog.get()));
  }, []);

  useEffect(() => {
    if (!isSmsAvailable) return;
    hasSmsPermissions().then((ok) => ok && setPermission('granted'));
    return onSmsImported(refreshLog);
  }, [refreshLog]);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const askPermission = () => run(async () => setPermission(await requestSmsPermissions()));
  const loadSenders = () => run(async () => setSenders(await Sms.listSenders(5000)));

  const toggleSender = (s: SenderSummary, on: boolean) => {
    const next = new Set(watched);
    if (on) next.add(s.key);
    else next.delete(s.key);
    setWatched(next);
    Sms.setWatchedSenders([...next]);
  };

  const readHistory = () => run(async () => setHistory(await Sms.readInbox([...watched], 0, 10000)));

  const historyPreview = useMemo(() => (history ? history.slice(-10).reverse() : []), [history]);

  const s = styles(theme);

  if (!isSmsAvailable) {
    return (
      <View style={s.center}>
        <Text style={s.text}>The SMS module is not in this build.</Text>
        <Text style={s.muted}>Install the Android development build (EAS profile “development”). Expo Go cannot read SMS.</Text>
      </View>
    );
  }

  return (
    <ScrollView style={s.screen} contentContainerStyle={s.content}>
      {error && <Text style={s.error}>{error}</Text>}

      <Text style={s.h}>1. Permission</Text>
      <Text style={s.muted}>Status: {permission}</Text>
      {permission !== 'granted' && <Button label="Allow SMS access" onPress={askPermission} theme={theme} />}
      {permission === 'blocked' && (
        <Text style={s.muted}>Blocked. Enable SMS in Android Settings → Apps → Birr Tracker → Permissions.</Text>
      )}

      <Text style={s.h}>2. Pick bank senders</Text>
      <Button label={senders.length ? 'Rescan senders' : 'Scan inbox senders'} onPress={loadSenders} theme={theme} disabled={permission !== 'granted'} />
      {senders.map((sender) => (
        <View key={sender.key} style={s.row}>
          <View style={{ flex: 1 }}>
            <Text style={s.text}>
              {sender.address} <Text style={s.muted}>· {sender.count} msgs</Text>
            </Text>
            <Text style={s.muted} numberOfLines={2}>
              {sender.lastBody}
            </Text>
          </View>
          <Switch value={watched.has(sender.key)} onValueChange={(on) => toggleSender(sender, on)} />
        </View>
      ))}
      <Text style={s.muted}>Watching: {watched.size ? [...watched].join(', ') : 'none'}</Text>

      <Text style={s.h}>3. Read history from watched senders</Text>
      <Button label="Read inbox" onPress={readHistory} theme={theme} disabled={permission !== 'granted' || watched.size === 0} />
      {history && <Text style={s.muted}>{history.length} messages found. Newest 10:</Text>}
      {historyPreview.map((m) => (
        <View key={m.id} style={s.card}>
          <Text style={s.muted}>
            {m.address} · {new Date(m.timestamp).toLocaleString()}
          </Text>
          <Text style={s.text} selectable>
            {m.body}
          </Text>
        </View>
      ))}

      <Text style={s.h}>4. Live receiver log</Text>
      <Text style={s.muted}>
        Close the app fully, get an SMS from a watched sender, then reopen. You should see “received” and “task_ran”.
      </Text>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Button label="Refresh" onPress={refreshLog} theme={theme} />
        <Button
          label="Clear"
          onPress={() => {
            Sms.debugLog.clear();
            refreshLog();
          }}
          theme={theme}
        />
      </View>
      {log.length === 0 && <Text style={s.muted}>No events yet.</Text>}
      {log.map((e, i) => (
        <Text key={`${e.time}-${i}`} style={[s.text, e.stage === 'start_failed' && s.error]}>
          {new Date(e.time).toLocaleTimeString()} · {e.stage} · {e.address}
        </Text>
      ))}

      {busy && <ActivityIndicator style={{ marginTop: 16 }} />}
    </ScrollView>
  );
}

type Theme = { background: string; backgroundSelected: string; backgroundElement: string; text: string; textSecondary: string };

function Button({ label, onPress, theme, disabled }: { label: string; onPress: () => void; theme: Theme; disabled?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        { backgroundColor: theme.backgroundSelected, paddingVertical: 10, paddingHorizontal: 14, borderRadius: 10, alignSelf: 'flex-start' },
        (pressed || disabled) && { opacity: 0.5 },
      ]}>
      <Text style={{ color: theme.text, fontWeight: '600' }}>{label}</Text>
    </Pressable>
  );
}

const styles = (t: Theme) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: t.background },
    content: { padding: 16, gap: 10, paddingBottom: 48 },
    center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 8, backgroundColor: t.background },
    h: { color: t.text, fontSize: 18, fontWeight: '700', marginTop: 16 },
    text: { color: t.text, fontSize: 14 },
    muted: { color: t.textSecondary, fontSize: 13 },
    error: { color: '#D93025' },
    row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: t.backgroundSelected },
    card: { backgroundColor: t.backgroundElement, padding: 10, borderRadius: 10, gap: 4 },
  });
