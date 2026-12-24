import { PermissionsAndroid, Platform } from 'react-native';

export type SmsPermissionResult = 'granted' | 'denied' | 'blocked';

/** Asks for READ_SMS (history) and RECEIVE_SMS (live import). Both are needed. */
export async function requestSmsPermissions(): Promise<SmsPermissionResult> {
  if (Platform.OS !== 'android') return 'denied';
  const { READ_SMS, RECEIVE_SMS } = PermissionsAndroid.PERMISSIONS;
  const result = await PermissionsAndroid.requestMultiple([READ_SMS, RECEIVE_SMS]);
  const values = [result[READ_SMS], result[RECEIVE_SMS]];
  if (values.every((v) => v === PermissionsAndroid.RESULTS.GRANTED)) return 'granted';
  if (values.some((v) => v === PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN)) return 'blocked';
  return 'denied';
}

export async function hasSmsPermissions(): Promise<boolean> {
  if (Platform.OS !== 'android') return false;
  const { READ_SMS, RECEIVE_SMS } = PermissionsAndroid.PERMISSIONS;
  const [read, receive] = await Promise.all([
    PermissionsAndroid.check(READ_SMS),
    PermissionsAndroid.check(RECEIVE_SMS),
  ]);
  return read && receive;
}
