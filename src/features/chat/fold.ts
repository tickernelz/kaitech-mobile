import { useSyncExternalStore } from 'react';
import { onAccountForgotten } from '../../auth/session';

export const PHONE_LINES = 13;
export const CAPTION_LESS = 5;
export const MIN_LINES = 6;
export const SLACK = 3;
export const SHARE = 0.5;
export const LIST_SHARE = 0.8;
export const QUICK_CHARS = 160;

const HOLD_MS = 800;
let heldUntil = 0;

export function holdBottom() {
  heldUntil = Date.now() + HOLD_MS;
}

export function bottomHeld(): boolean {
  return Date.now() < heldUntil;
}

export type EndScroller = { scrollToEnd: (options?: { animated?: boolean }) => void };
const heldEnds = new WeakSet<EndScroller>();

export function holdEnd(instance: EndScroller) {
  if (heldEnds.has(instance)) return;
  heldEnds.add(instance);
  let end = instance.scrollToEnd.bind(instance);
  const held: EndScroller['scrollToEnd'] = (options) => {
    if (!bottomHeld()) end(options);
  };
  Object.defineProperty(instance, 'scrollToEnd', {
    configurable: true,
    enumerable: true,
    get: () => held,
    set: (next: EndScroller['scrollToEnd']) => {
      end = next.bind(instance);
    },
  });
}

const opened = new Set<string>();
const folded = new Set<string>();
const cuts = new Map<string, number | null>();
const kept = new Map<string, ReadonlyMap<string, number>>();
const listeners = new Map<string, Set<() => void>>();

function notify(key: string) {
  listeners.get(key)?.forEach((listener) => listener());
}

function subscribe(key: string) {
  return (listener: () => void) => {
    let own = listeners.get(key);
    if (!own) listeners.set(key, (own = new Set()));
    own.add(listener);
    return () => {
      own.delete(listener);
      if (!own.size) listeners.delete(key);
    };
  };
}

export function isFoldOpen(key: string): boolean {
  return opened.has(key);
}

export function setFoldOpen(key: string, open: boolean) {
  if (opened.has(key) === open) return;
  if (open) opened.add(key);
  else opened.delete(key);
  notify(key);
}

export function setFolded(key: string, isFolded: boolean) {
  if (folded.has(key) === isFolded) return;
  if (isFolded) folded.add(key);
  else folded.delete(key);
  notify(key);
}

export type FoldState = 'plain' | 'folded' | 'open';

function stateOf(key: string): FoldState {
  return !folded.has(key) ? 'plain' : opened.has(key) ? 'open' : 'folded';
}

export function useFoldState(key: string): FoldState {
  return useSyncExternalStore(subscribe(key), () => stateOf(key));
}

export function useFoldOpen(key: string): boolean {
  return useSyncExternalStore(subscribe(key), () => opened.has(key));
}

export function textKey(text: string): string {
  let hash = 0x811c9dc5;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return `${text.length}:${(hash >>> 0).toString(36)}`;
}

export function knownCut(signature: string): number | null | undefined {
  return cuts.get(signature);
}

export function knownLines(signature: string): ReadonlyMap<string, number> | undefined {
  return kept.get(signature);
}

export function rememberCut(signature: string, cut: number | null, lines?: ReadonlyMap<string, number>) {
  cuts.set(signature, cut);
  if (lines) kept.set(signature, lines);
  else kept.delete(signature);
}

export function resetFolds() {
  const keys = [...new Set([...opened, ...folded])];
  opened.clear();
  folded.clear();
  cuts.clear();
  kept.clear();
  keys.forEach(notify);
}

onAccountForgotten(() => resetFolds());

export function foldLines(line: number, room: number, base: number): number {
  return Math.max(MIN_LINES, Math.min(base, Math.floor((room * SHARE) / line)));
}

export function mayFold(text: string, base: number): boolean {
  if (text.length > QUICK_CHARS) return true;
  let breaks = 0;
  for (const char of text) if (char === '\n' && ++breaks >= Math.min(base, MIN_LINES)) return true;
  return false;
}

export function shouldFold(natural: number, lines: number, line: number): boolean {
  return natural > (lines + SLACK) * line + 1;
}

export function pickCut(candidates: number[], limit: number): number | null {
  let best = 0;
  for (const at of candidates) if (at <= limit + 0.5 && at > best) best = at;
  return best > 0 ? Math.ceil(best) : null;
}
