import { AppState } from 'react-native';

const appStates: ((next: string) => void)[] = [];

jest.mock('expo-network', () => require('./fixtures/network').expoNetwork);

let fixture: typeof import('./fixtures/network');

async function settle() {
  for (let i = 0; i < 10; i += 1) await Promise.resolve();
}

let network: typeof import('../src/api/network');

beforeEach(() => {
  jest.resetModules();
  jest.useFakeTimers();
  appStates.length = 0;
  Object.defineProperty(AppState, 'currentState', { value: 'active', configurable: true, writable: true });
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, listener) => {
    appStates.push(listener as (next: string) => void);
    return { remove: () => undefined };
  });
  fixture = require('./fixtures/network') as typeof import('./fixtures/network');
  network = require('../src/api/network') as typeof import('../src/api/network');
});

afterEach(() => {
  fixture.setNetwork({ isConnected: true, isInternetReachable: true });
  jest.useRealTimers();
});

test('an offline reading taken in the background clears when the app comes back, though Android sends no new event', async () => {
  expect(network.networkOnline()).toBe(true);
  await settle();
  AppState.currentState = 'background';
  appStates.forEach((listener) => listener('background'));
  fixture.setNetwork({ isConnected: false, isInternetReachable: false });
  expect(network.networkOnline()).toBe(false);
  fixture.setNetworkSilently({ isConnected: true, isInternetReachable: true });
  AppState.currentState = 'active';
  appStates.forEach((listener) => listener('active'));
  await settle();
  expect(network.networkOnline()).toBe(true);
});

test('a stuck offline reading in the foreground heals on the next check, and a real outage keeps showing', async () => {
  const seen: boolean[] = [];
  network.onNetworkChange((online) => seen.push(online));
  await settle();
  fixture.setNetwork({ isConnected: false });
  await jest.advanceTimersByTimeAsync(network.offlineRecheckMs * 3);
  expect(network.networkOnline()).toBe(false);
  fixture.setNetworkSilently({ isConnected: true, isInternetReachable: true });
  await jest.advanceTimersByTimeAsync(network.offlineRecheckMs);
  expect(network.networkOnline()).toBe(true);
  expect(seen).toEqual([false, true]);
});

test('a reading that started before a newer network event never overwrites it, and the offline re-check keeps running', async () => {
  expect(network.networkOnline()).toBe(true);
  await settle();
  fixture.holdQueries();
  appStates.forEach((listener) => listener('active'));
  await settle();
  fixture.setNetwork({ isConnected: false });
  expect(network.networkOnline()).toBe(false);
  fixture.answerHeldQueries({ isConnected: true, isInternetReachable: true });
  await settle();
  expect(network.networkOnline()).toBe(false);
  fixture.setNetworkSilently({ isConnected: true, isInternetReachable: true });
  await jest.advanceTimersByTimeAsync(network.offlineRecheckMs);
  expect(network.networkOnline()).toBe(true);
});
