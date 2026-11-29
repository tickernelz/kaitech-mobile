import type { NetworkState } from 'expo-network';

let state: Partial<NetworkState> = { isConnected: true, isInternetReachable: true };
const listeners = new Set<(next: Partial<NetworkState>) => void>();

export const expoNetwork = {
  addNetworkStateListener: (listener: (next: Partial<NetworkState>) => void) => {
    listeners.add(listener);
    return { remove: () => listeners.delete(listener) };
  },
  getNetworkStateAsync: async () => state,
};

export function setNetworkSilently(next: Partial<NetworkState>) {
  state = next;
}

export function setNetwork(next: Partial<NetworkState>) {
  state = next;
  listeners.forEach((listener) => listener(next));
}
