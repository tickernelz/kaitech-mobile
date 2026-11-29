import { act, renderHook, waitFor } from '@testing-library/react-native';
import type { NetworkState } from 'expo-network';

const network = require('./fixtures/network') as typeof import('./fixtures/network');

jest.mock('expo-network', () => require('./fixtures/network').expoNetwork);
jest.mock('expo-router', () => ({ useFocusEffect: jest.fn() }));
jest.mock('expo-sqlite/kv-store', () => ({ getItemSync: () => null, setItemSync: () => undefined, removeItemSync: () => undefined, getAllKeysSync: () => [] }));
jest.mock('../src/auth/session', () => ({
  onAccountForgotten: () => () => undefined,
  useSession: () => ({ active: { id: 'u1_a' } }),
}));

const { networkOnline, recheckNetwork } = require('../src/api/network') as typeof import('../src/api/network');
const { useResource } = require('../src/api/resource') as typeof import('../src/api/resource');

async function setNetwork(state: Partial<NetworkState>) {
  await act(() => network.setNetwork(state));
}

const offline = () => setNetwork({ isConnected: false });
const online = () => setNetwork({ isConnected: true, isInternetReachable: true });

beforeAll(async () => {
  networkOnline();
  await act(() => recheckNetwork());
});

beforeEach(online);

it('loads a failed resource on screen again once the connection returns, without a tap', async () => {
  await offline();
  const fetcher = jest.fn<Promise<string>, []>().mockRejectedValueOnce(new TypeError('Network request failed')).mockResolvedValue('decision card');
  const { result } = await renderHook(() => useResource('card.7', fetcher));
  await waitFor(() => expect(result.current.error).toBeDefined());
  await online();
  await waitFor(() => expect(result.current.data).toBe('decision card'));
  expect(result.current.error).toBeUndefined();
  expect(fetcher).toHaveBeenCalledTimes(2);
});

it('leaves a healthy resource alone when the connection returns', async () => {
  const fetcher = jest.fn(async () => 'activity');
  const { result } = await renderHook(() => useResource('activity', fetcher));
  await waitFor(() => expect(result.current.data).toBe('activity'));
  await offline();
  await online();
  expect(fetcher).toHaveBeenCalledTimes(1);
});

it('loads a failed key once when several views show it', async () => {
  await offline();
  const fetcher = jest.fn<Promise<string>, []>().mockRejectedValueOnce(new TypeError('Network request failed')).mockResolvedValue('finding');
  const { result } = await renderHook(() => [useResource('finding.3', fetcher), useResource('finding.3', fetcher)]);
  await waitFor(() => expect(result.current[0].error).toBeDefined());
  expect(fetcher).toHaveBeenCalledTimes(1);
  await online();
  await waitFor(() => expect(result.current[1].data).toBe('finding'));
  expect(fetcher).toHaveBeenCalledTimes(2);
});

it('does not load a failed resource that is no longer on screen', async () => {
  await offline();
  const fetcher = jest.fn<Promise<string>, []>().mockRejectedValue(new TypeError('Network request failed'));
  const { result, unmount } = await renderHook(() => useResource('mom.meeting.9', fetcher));
  await waitFor(() => expect(result.current.error).toBeDefined());
  await unmount();
  await online();
  expect(fetcher).toHaveBeenCalledTimes(1);
});

it('does not load a resource the server refused when the connection returns', async () => {
  await offline();
  const fetcher = jest.fn<Promise<string>, []>().mockRejectedValue(Object.assign(new Error('Forbidden'), { code: 'forbidden' }));
  const { result } = await renderHook(() => useResource('record.42', fetcher));
  await waitFor(() => expect(result.current.error).toBeDefined());
  await online();
  expect(fetcher).toHaveBeenCalledTimes(1);
});

it('loads once more when a request still running at reconnect fails afterwards', async () => {
  await offline();
  let fail: (error: unknown) => void = () => undefined;
  const fetcher = jest
    .fn<Promise<string>, []>()
    .mockImplementationOnce(() => new Promise((_, reject) => { fail = reject; }))
    .mockResolvedValue('meeting');
  const { result } = await renderHook(() => useResource('mom.meeting.12', fetcher));
  await waitFor(() => expect(result.current.loading).toBe(true));
  await online();
  expect(fetcher).toHaveBeenCalledTimes(1);
  await act(async () => fail(new TypeError('Network request failed')));
  await waitFor(() => expect(result.current.data).toBe('meeting'));
  expect(result.current.error).toBeUndefined();
  expect(fetcher).toHaveBeenCalledTimes(2);
});
