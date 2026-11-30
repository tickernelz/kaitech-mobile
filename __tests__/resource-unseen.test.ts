import { act, renderHook, waitFor } from '@testing-library/react-native';

const mockAccount = { id: 'u1_a' };

jest.mock('expo-sqlite/kv-store', () => ({
  getItemSync: () => null,
  setItemSync: () => undefined,
  removeItemSync: () => undefined,
  getAllKeysSync: () => [],
}));
jest.mock('expo-router', () => ({ useFocusEffect: (effect: () => void | (() => void)) => require('react').useEffect(effect, [effect]) }));
jest.mock('../src/auth/session', () => ({
  onAccountForgotten: () => undefined,
  useSession: () => ({ active: mockAccount }),
}));

const { useResource, warm } = require('../src/api/resource') as typeof import('../src/api/resource');

it('reloads, on first sight, an answer fetched while no screen showed it', async () => {
  await act(async () => {
    await warm(mockAccount as never, 'discovery.conversations.4', async () => ['kickoff']);
  });
  const fetcher = jest.fn(async () => ['kickoff', 'made on the web a moment later']);
  const { result } = await renderHook(() => useResource<string[]>('discovery.conversations.4', fetcher));
  await waitFor(() => expect(result.current.data).toEqual(['kickoff', 'made on the web a moment later']));
  expect(fetcher).toHaveBeenCalledTimes(1);
});

it('fetches a shown screen\'s own first answer once', async () => {
  const fetcher = jest.fn(async () => ['plan']);
  const { result } = await renderHook(() => useResource<string[]>('discovery.conversations.7', fetcher));
  await waitFor(() => expect(result.current.data).toEqual(['plan']));
  await act(async () => undefined);
  expect(fetcher).toHaveBeenCalledTimes(1);
});

it('does not reload an answer a shown screen already fetched', async () => {
  const first = jest.fn(async () => ['budget']);
  const shown = await renderHook(() => useResource<string[]>('discovery.conversations.5', first));
  await waitFor(() => expect(shown.result.current.data).toEqual(['budget']));
  const second = jest.fn(async () => ['budget', 'again']);
  const again = await renderHook(() => useResource<string[]>('discovery.conversations.5', second));
  await act(async () => undefined);
  expect(again.result.current.data).toEqual(['budget']);
  expect(second).not.toHaveBeenCalled();
});

it('reloads an answer whose hidden fetch was still running when a screen first showed it', async () => {
  let release!: (value: string[]) => void;
  const fetcher = jest
    .fn<Promise<string[]>, []>()
    .mockImplementationOnce(() => new Promise<string[]>((resolve) => (release = resolve)))
    .mockImplementation(async () => ['kickoff', 'made on the web while the first fetch ran']);
  const warming = warm(mockAccount as never, 'discovery.conversations.6', fetcher);
  const { result } = await renderHook(() => useResource<string[]>('discovery.conversations.6', fetcher));
  await act(async () => {
    release(['kickoff']);
    await warming;
  });
  await waitFor(() => expect(result.current.data).toEqual(['kickoff', 'made on the web while the first fetch ran']));
  expect(fetcher).toHaveBeenCalledTimes(2);
});

it('reloads a background answer only after the screen has drawn a frame', async () => {
  const frames: FrameRequestCallback[] = [];
  const raf = jest.spyOn(global, 'requestAnimationFrame').mockImplementation((callback) => frames.push(callback));
  await act(async () => {
    await warm(mockAccount as never, 'discovery.conversations.8', async () => ['kickoff']);
  });
  const fetcher = jest.fn(async () => ['kickoff', 'newer']);
  const { result } = await renderHook(() => useResource<string[]>('discovery.conversations.8', fetcher));
  expect(result.current.data).toEqual(['kickoff']);
  expect(result.current.loading).toBe(false);
  expect(fetcher).not.toHaveBeenCalled();
  await act(async () => {
    frames.splice(0).forEach((frame) => frame(0));
  });
  await waitFor(() => expect(result.current.data).toEqual(['kickoff', 'newer']));
  expect(fetcher).toHaveBeenCalledTimes(1);
  raf.mockRestore();
});
