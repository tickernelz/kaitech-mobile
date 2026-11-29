import type { NetworkState } from 'expo-network';

let state: Partial<NetworkState> = { isConnected: true, isInternetReachable: true };
const listeners = new Set<(next: Partial<NetworkState>) => void>();

export const expoNetwork = {
  addNetworkStateListener: (listener: (next: Partial<NetworkState>) => void) => {
    listeners.add(listener);
    return { remove: () => listeners.delete(listener) };
  },
  getNetworkStateAsync: () => (holding ? new Promise<Partial<NetworkState>>((resolve) => held.push(resolve)) : Promise.resolve(state)),
};

let holding = false;
const held: ((value: Partial<NetworkState>) => void)[] = [];

export function holdQueries() {
  holding = true;
}

export function answerHeldQueries(value: Partial<NetworkState>) {
  holding = false;
  held.splice(0).forEach((resolve) => resolve(value));
}

export function setNetworkSilently(next: Partial<NetworkState>) {
  state = next;
}

export function setNetwork(next: Partial<NetworkState>) {
  state = next;
  listeners.forEach((listener) => listener(next));
}
