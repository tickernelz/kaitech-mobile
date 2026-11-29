import { renderHook, waitFor } from '@testing-library/react-native';

const mockStore = new Map<string, string>();
const mockForgotten: ((id: string) => void)[] = [];
let mockActive = { id: 'u1_a' };

jest.mock('expo-sqlite/kv-store', () => ({
  getItemSync: (key: string) => mockStore.get(key) ?? null,
  setItemSync: (key: string, value: string) => void mockStore.set(key, value),
  removeItemSync: (key: string) => mockStore.delete(key),
  getAllKeysSync: () => [...mockStore.keys()],
}));
jest.mock('expo-router', () => ({ useFocusEffect: jest.fn() }));
jest.mock('../src/auth/session', () => ({
  onAccountForgotten: (listener: (id: string) => void) => mockForgotten.push(listener),
  useSession: () => ({ active: mockActive }),
}));

const { useResource } = require('../src/api/resource') as typeof import('../src/api/resource');

class ApiError extends Error {
  constructor(readonly code: string) {
    super(code);
  }
}

const saved = (data: unknown) => JSON.stringify({ data, at: 1 });

beforeEach(() => {
  mockActive = { id: 'u1_a' };
});

it('keeps an answer for the next launch and shows a kept answer at once while it refreshes', async () => {
  const { result } = await renderHook(() => useResource<string>('discovery.panel.4', async () => 'panel of Budi', 30_000, true));
  await waitFor(() => expect(result.current.data).toBe('panel of Budi'));
  expect(JSON.parse(mockStore.get('resource:u1_a:discovery.panel.4') ?? '{}').data).toBe('panel of Budi');

  mockStore.set('resource:u1_a:discovery.panel.5', saved('panel from the last launch'));
  let release!: (value: string) => void;
  const fetcher = jest.fn(() => new Promise<string>((resolve) => (release = resolve)));
  const again = await renderHook(() => useResource<string>('discovery.panel.5', fetcher, 30_000, true));
  expect(again.result.current.data).toBe('panel from the last launch');
  await waitFor(() => expect(fetcher).toHaveBeenCalled());
  release('newer panel');
  await waitFor(() => expect(again.result.current.data).toBe('newer panel'));
});

it('never shows one account the kept answer of another, and drops it when that account signs out', async () => {
  mockStore.set('resource:u1_a:mom.board.40', saved('meetings of Budi'));
  mockActive = { id: 'u2_a' };
  const sari = await renderHook(() => useResource<string>('mom.board.40', () => new Promise<string>(() => undefined), 30_000, true));
  expect(sari.result.current.data).toBeUndefined();

  mockForgotten.forEach((listener) => listener('u1_a'));
  expect([...mockStore.keys()].filter((key) => key.startsWith('resource:u1_a:'))).toEqual([]);
  mockActive = { id: 'u1_a' };
  const back = await renderHook(() => useResource<string>('mom.board.40', () => new Promise<string>(() => undefined), 30_000, true));
  expect(back.result.current.data).toBeUndefined();
});

it('drops a kept answer the server no longer lets this account read', async () => {
  mockStore.set('resource:u1_a:discovery.panel.9', saved('panel of a programme'));
  const { result } = await renderHook(() =>
    useResource<string>('discovery.panel.9', async () => {
      throw new ApiError('forbidden');
    }, 30_000, true),
  );
  await waitFor(() => expect(result.current.data).toBeUndefined());
  expect(mockStore.has('resource:u1_a:discovery.panel.9')).toBe(false);
});
