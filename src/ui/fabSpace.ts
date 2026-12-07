import { useSyncExternalStore } from 'react';
import { space } from '../theme';

export const fabSize = 56;
export const fabClearance = fabSize + space.lg * 2;

let height = fabSize;
const listeners = new Set<() => void>();

export function setFabHeight(next: number) {
  const rounded = Math.max(fabSize, Math.ceil(next));
  if (rounded === height) return;
  height = rounded;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useFabClearance(): number {
  return useSyncExternalStore(subscribe, () => height) + space.lg * 2;
}
