import * as LocalAuthentication from 'expo-local-authentication';
import { Platform } from 'react-native';

/** True when the phone has a fingerprint/face sensor with at least one enrolled. */
export async function canUseBiometrics(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  try {
    return (await LocalAuthentication.hasHardwareAsync()) && (await LocalAuthentication.isEnrolledAsync());
  } catch {
    return false;
  }
}

export async function authenticateBiometric(promptMessage: string): Promise<boolean> {
  if (!(await canUseBiometrics())) return false;
  const result = await LocalAuthentication.authenticateAsync({ promptMessage, disableDeviceFallback: true, cancelLabel: 'Use PIN' });
  return result.success;
}
