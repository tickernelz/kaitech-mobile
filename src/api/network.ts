import { addNetworkStateListener, getNetworkStateAsync, type NetworkState } from 'expo-network';
import { useEffect, useRef, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

export type Notice = 'offline' | 'failed' | null;

export const offlineRecheckMs = 3000;

export function isOnline(network: Pick<NetworkState, 'isConnected' | 'isInternetReachable'>): boolean {
  return network.isConnected !== false && network.isInternetReachable !== false;
}

export function noticeFor({ online, shown, failed }: { online: boolean; shown: boolean; failed: boolean }): Notice {
  if (!shown) return null;
  if (!online) return 'offline';
  return failed ? 'failed' : null;
}

let online = true;
let started = false;
let asked = 0;
let timer: ReturnType<typeof setInterval> | null = null;
const listeners = new Set<(online: boolean) => void>();

function pace() {
  const wanted = !online && AppState.currentState === 'active';
  if (wanted && !timer) timer = setInterval(() => void recheckNetwork(), offlineRecheckMs);
  if (!wanted && timer) {
    clearInterval(timer);
    timer = null;
  }
}

function publish(next: boolean) {
  if (next !== online) {
    online = next;
    listeners.forEach((listener) => listener(next));
  }
  pace();
}

export async function recheckNetwork(): Promise<boolean> {
  start();
  const ask = ++asked;
  try {
    const network = await getNetworkStateAsync();
    if (ask === asked) publish(isOnline(network));
  } catch {
    return online;
  }
  return online;
}

function start() {
  if (started) return;
  started = true;
  addNetworkStateListener((network) => {
    asked += 1;
    publish(isOnline(network));
  });
  AppState.addEventListener('change', (next) => {
    if (next === 'active') void recheckNetwork();
    else pace();
  });
  void recheckNetwork();
}

export function networkOnline(): boolean {
  start();
  return online;
}

export function onNetworkChange(listener: (online: boolean) => void): () => void {
  start();
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function subscribe(listener: () => void) {
  return onNetworkChange(listener);
}

export function useOnline(): boolean {
  return useSyncExternalStore(subscribe, networkOnline);
}

export function useConnection({ shown, failed, refresh }: { shown: boolean; failed: boolean; refresh: () => void }): { online: boolean; notice: Notice } {
  const online = useOnline();
  const wasOnline = useRef(online);
  const latest = useRef(refresh);
  useEffect(() => {
    latest.current = refresh;
  });
  useEffect(() => {
    if (online && !wasOnline.current) latest.current();
    wasOnline.current = online;
  }, [online]);
  return { online, notice: noticeFor({ online, shown, failed }) };
}
