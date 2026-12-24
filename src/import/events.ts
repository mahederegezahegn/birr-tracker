import type { RawSms } from '@modules/sms';

type Listener = (sms: Omit<RawSms, 'id'>) => void;
const listeners = new Set<Listener>();

/** Lets an open screen react to SMS imported by the headless task (same JS runtime). */
export function onSmsImported(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function emitSmsImported(sms: Omit<RawSms, 'id'>) {
  listeners.forEach((l) => l(sms));
}
