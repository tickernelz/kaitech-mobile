import Storage from 'expo-sqlite/kv-store';
import { useSyncExternalStore } from 'react';
import { onAccountForgotten } from '../../auth/session';

export type TasksMode = 'tasks' | 'tickets';

const listeners = new Set<() => void>();
const modes = new Map<string, TasksMode>();

function key(account: string) {
  return `tasks.mode.${account}`;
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

export function tasksMode(account: string): TasksMode {
  let mode = modes.get(account);
  if (mode === undefined) {
    mode = Storage.getItemSync(key(account)) === 'tickets' ? 'tickets' : 'tasks';
    modes.set(account, mode);
  }
  return mode;
}

export function setTasksMode(account: string, mode: TasksMode) {
  if (tasksMode(account) === mode) return;
  modes.set(account, mode);
  Storage.setItemSync(key(account), mode);
  notify();
}

export function useTasksMode(account: string | null): TasksMode {
  return useSyncExternalStore(subscribe, () => (account ? tasksMode(account) : 'tasks'));
}

onAccountForgotten((account) => {
  modes.delete(account);
  Storage.removeItemSync(key(account));
  notify();
});
