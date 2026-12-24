import { requireOptionalNativeModule } from 'expo';
import { Platform } from 'react-native';

export type SenderSummary = {
  /** Normalized sender id used for matching (e.g. "cbe", "127", "912345678"). */
  key: string;
  /** Address exactly as Android stores it (e.g. "CBE", "+251912345678"). */
  address: string;
  /** Messages from this sender among the scanned ones. */
  count: number;
  lastDate: number;
  /** First 160 characters of the newest message, for the sender picker preview. */
  lastBody: string;
};

export type RawSms = {
  id: string;
  address: string;
  body: string;
  timestamp: number;
};

type SmsNativeModule = {
  hasReadPermission(): boolean;
  setWatchedSenders(addresses: string[]): void;
  getWatchedSenders(): string[];
  normalizeSender(address: string): string;
  listSenders(scanLimit: number): Promise<SenderSummary[]>;
  readInbox(addresses: string[], since: number, limit: number): Promise<RawSms[]>;
  debugLogAdd(stage: string, address: string): void;
  debugLogGet(): string[];
  debugLogClear(): void;
};

const native = Platform.OS === 'android' ? requireOptionalNativeModule<SmsNativeModule>('SmsModule') : null;

/** False in Expo Go, on iOS and on web. The SMS features need the Android dev build. */
export const isSmsAvailable = native != null;

function mod(): SmsNativeModule {
  if (!native) throw new Error('SmsModule is unavailable. Run the Android development build, not Expo Go.');
  return native;
}

export const Sms = {
  hasReadPermission: () => mod().hasReadPermission(),
  setWatchedSenders: (addresses: string[]) => mod().setWatchedSenders(addresses),
  getWatchedSenders: () => mod().getWatchedSenders(),
  normalizeSender: (address: string) => mod().normalizeSender(address),
  listSenders: (scanLimit = 5000) => mod().listSenders(scanLimit),
  readInbox: (addresses: string[], since = 0, limit = 10000) => mod().readInbox(addresses, since, limit),
  debugLog: {
    add: (stage: string, address: string) => mod().debugLogAdd(stage, address),
    get: () => mod().debugLogGet(),
    clear: () => mod().debugLogClear(),
  },
};

/** Must match SmsHeadlessTaskService.TASK_KEY in Kotlin. */
export const SMS_IMPORT_TASK = 'BirrSmsImport';
