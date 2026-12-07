import { useFocusEffect } from 'expo-router';
import Storage from 'expo-sqlite/kv-store';
import { useCallback, useEffect, useRef, useSyncExternalStore } from 'react';
import type { Account } from '../auth/oauth';
import { onAccountForgotten, useSession } from '../auth/session';
import { onNetworkChange } from './network';

type Entry = { data?: unknown; error?: unknown; at: number; loading: boolean; unseen?: boolean };

const entries = new Map<string, Entry>();
const viewers = new Map<string, number>();
const loads = new Map<string, number>();
const listeners = new Map<string, Set<() => void>>();
const idle: Entry = { at: 0, loading: false };
const generations = new Map<string, number>();
const invalidatedWhileLoading = new Set<string>();
const inFlight = new Map<string, { generation: number; run: Promise<void> }>();

function generationOf(key: string): number {
  return generations.get(key.slice(0, key.indexOf(':'))) ?? 0;
}

const storedPrefix = 'resource:';
const keptKeys = new Set<string>();
const hydrated = new Set<string>();
const answered = new Map<string, string>();

function entryOf(key: string, keepAcrossLaunches = false): Entry | undefined {
  if (keepAcrossLaunches) keptKeys.add(key);
  const known = entries.get(key);
  if (known || hydrated.has(key) || !keptKeys.has(key)) return known;
  hydrated.add(key);
  try {
    const raw = Storage.getItemSync(storedPrefix + key);
    if (!raw) return undefined;
    const saved = JSON.parse(raw) as { data: unknown; at: number };
    const entry: Entry = { data: saved.data, at: saved.at, loading: false };
    entries.set(key, entry);
    return entry;
  } catch {
    return undefined;
  }
}

function keep(key: string, entry: Entry) {
  if (!keptKeys.has(key)) return;
  if (entry.data === undefined) {
    Storage.removeItemSync(storedPrefix + key);
    return;
  }
  if (entry.at) Storage.setItemSync(storedPrefix + key, JSON.stringify({ data: entry.data, at: entry.at }));
}

function revoked(error: unknown): boolean {
  const code = error instanceof Error && 'code' in error ? error.code : null;
  return code === 'forbidden' || code === 'not_found' || code === 'employee_missing';
}

function notify(key: string) {
  listeners.get(key)?.forEach((listener) => listener());
}

function put(key: string, next: Partial<Entry>) {
  entries.set(key, { ...(entryOf(key) ?? idle), ...next });
  notify(key);
}

function sameAnswer(key: string, data: unknown): boolean {
  const text = JSON.stringify(data);
  const same = text !== undefined && answered.get(key) === text && entries.get(key)?.data !== undefined;
  if (text === undefined) answered.delete(key);
  else answered.set(key, text);
  return same;
}

async function fetchOnce<T>(key: string, generation: number, fetcher: () => Promise<T>): Promise<boolean> {
  put(key, { loading: true });
  const watched = (viewers.get(key) ?? 0) > 0;
  let next: Partial<Entry>;
  let unchanged = false;
  try {
    const data = await fetcher();
    unchanged = generationOf(key) === generation && sameAnswer(key, data);
    next = { data: unchanged ? entries.get(key)?.data : data, error: undefined, at: Date.now(), loading: false, unseen: !watched };
  } catch (error) {
    next = revoked(error) ? { error, data: undefined, at: 0, loading: false } : { error, loading: false };
  }
  const outdated = invalidatedWhileLoading.delete(key) && next.at !== undefined;
  if (generationOf(key) !== generation) return false;
  if (next.data === undefined) answered.delete(key);
  put(key, outdated ? { ...next, at: 0 } : next);
  if (!outdated && !unchanged && 'data' in next) keep(key, entries.get(key) ?? idle);
  return outdated || (next.unseen === true && (viewers.get(key) ?? 0) > 0);
}

export function load<T>(key: string, fetcher: () => Promise<T>): Promise<void> {
  const generation = generationOf(key);
  const running = inFlight.get(key);
  if (running && running.generation === generation) return running.run;
  loads.set(key, (loads.get(key) ?? 0) + 1);
  const run = fetchUntilCurrent(key, generation, fetcher).finally(() => {
    if (inFlight.get(key)?.run === run) inFlight.delete(key);
  });
  inFlight.set(key, { generation, run });
  return run;
}

async function fetchUntilCurrent<T>(key: string, generation: number, fetcher: () => Promise<T>) {
  while (await fetchOnce(key, generation, fetcher));
}

export function warm<T>(account: Account, path: string, fetcher: (account: Account) => Promise<T>, staleMs = 30_000): Promise<void> {
  const key = `${account.id}:${path}`;
  if (Date.now() - (entryOf(key, true)?.at ?? 0) <= staleMs) return Promise.resolve();
  return load(key, () => fetcher(account));
}

export function peek<T>(account: Account, path: string): T | undefined {
  return entryOf(`${account.id}:${path}`, true)?.data as T | undefined;
}

export function update<T>(key: string, change: (current: T | undefined) => T) {
  answered.delete(key);
  put(key, { data: change(entryOf(key)?.data as T | undefined) });
  keep(key, entries.get(key) ?? idle);
}

export function invalidate(prefix: string) {
  for (const [key, entry] of entries) {
    if (key.startsWith(prefix)) {
      if (entry.loading) invalidatedWhileLoading.add(key);
      entries.set(key, { ...entry, at: 0 });
      notify(key);
    }
  }
}

export function dropKept(accountId: string, gone: (path: string) => boolean) {
  const prefix = `${accountId}:`;
  const dropped = (key: string) => key.startsWith(prefix) && gone(key.slice(prefix.length));
  for (const stored of Storage.getAllKeysSync()) {
    if (stored.startsWith(storedPrefix) && dropped(stored.slice(storedPrefix.length))) Storage.removeItemSync(stored);
  }
  for (const key of [...entries.keys()]) {
    if (!dropped(key)) continue;
    entries.delete(key);
    hydrated.delete(key);
    answered.delete(key);
    notify(key);
  }
}

onAccountForgotten((accountId) => {
  generations.set(accountId, (generations.get(accountId) ?? 0) + 1);
  for (const key of [...entries.keys()]) if (key.startsWith(`${accountId}:`)) entries.delete(key);
  for (const key of [...answered.keys()]) if (key.startsWith(`${accountId}:`)) answered.delete(key);
  for (const key of [...loads.keys()]) if (key.startsWith(`${accountId}:`)) loads.delete(key);
  for (const key of [...hydrated]) if (key.startsWith(`${accountId}:`)) hydrated.delete(key);
  for (const key of [...keptKeys]) if (key.startsWith(`${accountId}:`)) keptKeys.delete(key);
  for (const key of Storage.getAllKeysSync()) if (key.startsWith(`${storedPrefix}${accountId}:`)) Storage.removeItemSync(key);
});

function subscribe(key: string, listener: () => void) {
  let set = listeners.get(key);
  if (!set) listeners.set(key, (set = new Set()));
  set.add(listener);
  return () => {
    set.delete(listener);
    if (set.size === 0) listeners.delete(key);
  };
}

const shown = new Map<string, Set<() => Promise<void>>>();
let watchingNetwork = false;

function reloadIfFailed(key: string) {
  const entry = entries.get(key);
  const refresh = shown.get(key)?.values().next().value;
  if (!refresh || entry?.error === undefined || entry.loading || revoked(entry.error)) return;
  void refresh();
}

function reloadFailed() {
  for (const key of shown.keys()) {
    const running = inFlight.get(key)?.run;
    if (running) void running.then(() => reloadIfFailed(key), () => reloadIfFailed(key));
    else reloadIfFailed(key);
  }
}

function show(key: string, refresh: () => Promise<void>) {
  if (!watchingNetwork) {
    watchingNetwork = true;
    onNetworkChange((online) => {
      if (online) reloadFailed();
    });
  }
  let refreshes = shown.get(key);
  if (!refreshes) shown.set(key, (refreshes = new Set()));
  refreshes.add(refresh);
  return () => {
    refreshes.delete(refresh);
    if (refreshes.size === 0) shown.delete(key);
  };
}

export type Resource<T> = {
  data: T | undefined;
  error: unknown;
  loading: boolean;
  refresh: () => Promise<void>;
  key: string | null;
};

export function useResource<T>(
  path: string | null,
  fetcher: (account: Account) => Promise<T>,
  staleMs = 30_000,
  keepAcrossLaunches = false,
): Resource<T> {
  const { active } = useSession();
  const key = active && path ? `${active.id}:${path}` : null;
  const fetcherRef = useRef(fetcher);
  useEffect(() => {
    fetcherRef.current = fetcher;
  });
  const entry = useSyncExternalStore(
    useCallback((listener: () => void) => (key ? subscribe(key, listener) : () => undefined), [key]),
    () => (key ? (entryOf(key, keepAcrossLaunches) ?? idle) : idle),
  );
  const refresh = useCallback(async () => {
    if (key && active) await load(key, () => fetcherRef.current(active));
  }, [key, active]);
  const refreshIfStale = useCallback(() => {
    if (key && Date.now() - (entryOf(key)?.at ?? 0) > staleMs) void refresh();
  }, [key, staleMs, refresh]);
  useFocusEffect(
    useCallback(() => {
      if (!key) return undefined;
      viewers.set(key, (viewers.get(key) ?? 0) + 1);
      const loadsAtFocus = loads.get(key) ?? 0;
      const frame = requestAnimationFrame(() => {
        if ((loads.get(key) ?? 0) !== loadsAtFocus) return;
        if (entryOf(key)?.unseen) void refresh();
        else refreshIfStale();
      });
      return () => {
        cancelAnimationFrame(frame);
        const left = (viewers.get(key) ?? 1) - 1;
        if (left > 0) viewers.set(key, left);
        else viewers.delete(key);
      };
    }, [key, refresh, refreshIfStale]),
  );
  useEffect(refreshIfStale, [refreshIfStale, entry.at]);
  useEffect(() => (key ? show(key, refresh) : undefined), [key, refresh]);
  return { data: entry.data as T | undefined, error: entry.error, loading: entry.loading, refresh, key };
}
