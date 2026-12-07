import Storage from 'expo-sqlite/kv-store';
import { useSyncExternalStore } from 'react';
import { onAccountForgotten } from '../../auth/session';

const limit = 200;
const none: Set<number> = new Set();
const listeners = new Set<() => void>();
const dismissed = new Map<string, Set<number>>();

function key(account: string) {
  return `home.failures.dismissed.${account}`;
}

function notify() {
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function read(account: string): Set<number> {
  const parsed: unknown = JSON.parse(Storage.getItemSync(key(account)) ?? '[]');
  return new Set(Array.isArray(parsed) ? parsed.filter((id): id is number => typeof id === 'number') : []);
}

export function dismissedFailures(account: string): Set<number> {
  let ids = dismissed.get(account);
  if (!ids) {
    ids = read(account);
    dismissed.set(account, ids);
  }
  return ids;
}

export function dismissFailures(account: string, ids: number[]) {
  const kept = [...dismissedFailures(account), ...ids].slice(-limit);
  dismissed.set(account, new Set(kept));
  Storage.setItemSync(key(account), JSON.stringify(kept));
  notify();
}

export function useUndismissedFailures(account: string | null, ids: number[]): number {
  const snapshot = useSyncExternalStore(subscribe, () => (account ? dismissedFailures(account) : none), () => none);
  return ids.filter((id) => !snapshot.has(id)).length;
}

onAccountForgotten((account) => {
  dismissed.delete(account);
  Storage.removeItemSync(key(account));
  notify();
});
