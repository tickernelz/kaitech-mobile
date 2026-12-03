import { useSyncExternalStore } from 'react';
import { space } from '../theme';

type CapsuleRoom = { shown: boolean; bottom: number; height: number };

export const capsuleHeightFallback = 56;
export const capsuleRoomGap = space.md;

let room: CapsuleRoom = { shown: false, bottom: 0, height: capsuleHeightFallback };
const openThreads = new Map<number, number>();
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

export function setCapsuleRoom(next: Partial<CapsuleRoom>) {
  const merged = { ...room, ...next };
  if (merged.shown === room.shown && merged.bottom === room.bottom && merged.height === room.height) return;
  room = merged;
  emit();
}

export function setThreadOverlap(channelId: number, overlap: number | null) {
  const before = openThreads.get(channelId);
  if (overlap === null) {
    if (before === undefined) return;
    openThreads.delete(channelId);
  } else {
    if (before === overlap) return;
    openThreads.set(channelId, overlap);
  }
  emit();
}

export function threadOverlapOf(channelId: number | null): number | null {
  return channelId === null ? null : (openThreads.get(channelId) ?? null);
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useCapsuleRoom(): CapsuleRoom {
  return useSyncExternalStore(subscribe, () => room);
}

export function useThreadOverlap(channelId: number | null): number | null {
  return useSyncExternalStore(subscribe, () => threadOverlapOf(channelId));
}

export function useCapsulePadding(base: number, safeBottom = 0): number {
  const current = useCapsuleRoom();
  if (!current.shown) return base;
  return Math.max(base, current.bottom + current.height + capsuleRoomGap - safeBottom);
}
