/**
 * Phone + password login against the backend. Needed once a day to send transactions; the rest
 * of the app works offline without it. The app's own PIN/biometric lock still guards the screen.
 */
import { router } from 'expo-router';
import { useState } from 'react';
import { TextInput, View } from 'react-native';
import Constants from 'expo-constants';

import { useColors, space, radius } from '@/theme';
import { ApiError, API_BASE_URL, login } from '@/sync/api';
import { Screen } from '@/ui/layout';
import { AppText, Banner, Button } from '@/ui/primitives';

const MIN_PASSWORD = 8;

export default function LoginScreen() {
  const c = useColors();
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const canSubmit = phone.trim().length >= 9 && password.length >= MIN_PASSWORD && !busy;

  const submit = async () => {
    if (!canSubmit) return;
    if (!API_BASE_URL) {
      setError('Backend address is not set yet. Ask the developer to set EXPO_PUBLIC_API_URL.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await login(phone.trim(), password, String(Constants.expoConfig?.version ?? '1.0.0'));
      router.back();
    } catch (e) {
      if (e instanceof ApiError && e.code === 'INVALID_CREDENTIALS') setError('Phone or password is wrong.');
      else if (e instanceof ApiError && e.code === 'EMPLOYEE_INACTIVE') setError('This employee is inactive. Ask the admin.');
      else if (e instanceof ApiError && e.code === 'NOT_CONFIGURED') setError('Backend address is not set yet.');
      else setError('Could not reach the server. Check the connection and try again.');
    } finally {
      setBusy(false);
    }
  };

  const field = { borderWidth: 1, borderColor: c.outlineVariant, borderRadius: radius.md, paddingHorizontal: space.md, paddingVertical: 12, color: c.text, fontSize: 16, backgroundColor: c.surfaceBright };

  return (
    <Screen>
      <View style={{ gap: space.md, paddingTop: space.lg }}>
        <AppText variant="headline">Log in</AppText>
        <AppText variant="caption" muted>
          Log in once a day to send transactions. The rest of the app works without internet.
        </AppText>
        {error && <Banner tone="error" icon="alert-circle-outline" title={error} />}
        <TextInput
          value={phone}
          onChangeText={setPhone}
          placeholder="Phone number"
          placeholderTextColor={c.textMuted}
          keyboardType="phone-pad"
          autoComplete="tel"
          textContentType="telephoneNumber"
          style={field}
          accessibilityLabel="Phone number"
        />
        <TextInput
          value={password}
          onChangeText={setPassword}
          placeholder="Password"
          placeholderTextColor={c.textMuted}
          secureTextEntry
          autoComplete="password"
          textContentType="password"
          style={field}
          accessibilityLabel="Password"
          onSubmitEditing={submit}
        />
        <Button label={busy ? 'Logging in…' : 'Log in'} onPress={submit} disabled={!canSubmit} style={{ alignSelf: 'stretch' }} />
      </View>
    </Screen>
  );
}
