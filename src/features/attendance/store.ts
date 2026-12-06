import { useSyncExternalStore } from 'react';
import { onAccountForgotten } from '../../auth/session';
import type { Attendance, Direction, Site } from './api';

export type Pending = { account: string; token: string; direction: Direction; site: Site | null; distance: number; until: number };
export type Recorded = { account: string; attendance: Attendance; direction: Direction };

let pending: Pending | null = null;
let recorded: Recorded | null = null;
const listeners = new Set<() => void>();

function changed() {
  listeners.forEach((listener) => listener());
}

export function holdCheck(next: Pending) {
  pending = next;
}

export function pendingCheck(account: string, now = Date.now()): Pending | null {
  return pending && pending.account === account && pending.until > now ? pending : null;
}

export function spendCheck() {
  pending = null;
}

export function markRecorded(next: Recorded | null) {
  recorded = next;
  changed();
}

export function useRecorded(account: string | null): Recorded | null {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => (recorded && recorded.account === account ? recorded : null),
  );
}

onAccountForgotten((id) => {
  if (pending?.account === id) pending = null;
  if (recorded?.account === id) {
    recorded = null;
    changed();
  }
});
