import Storage from 'expo-sqlite/kv-store';
import { useSyncExternalStore } from 'react';
import { onAccountForgotten } from '../../auth/session';

export type TasksMode = 'tasks' | 'tickets';

const listeners = new Set<() => void>();

function key(account: string) {
  return `tasks.mode.${account}`;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function tasksMode(account: string): TasksMode {
  return Storage.getItemSync(key(account)) === 'tickets' ? 'tickets' : 'tasks';
}

export function setTasksMode(account: string, mode: TasksMode) {
  if (tasksMode(account) === mode) return;
  Storage.setItemSync(key(account), mode);
  listeners.forEach((listener) => listener());
}

export function useTasksMode(account: string | null): TasksMode {
  return useSyncExternalStore(subscribe, () => (account ? tasksMode(account) : 'tasks'));
}

onAccountForgotten((account) => {
  Storage.removeItemSync(key(account));
  listeners.forEach((listener) => listener());
});
