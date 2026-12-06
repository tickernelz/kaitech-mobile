import { act, renderHook } from '@testing-library/react-native';

jest.mock('@shopify/flash-list', () => ({ FlashList: () => null }));
jest.mock('expo-sqlite/kv-store', () => ({ getItemSync: () => null, setItemSync: () => undefined, removeItemSync: () => undefined, getAllKeysSync: () => [] }));
const mockSession: { active: { id: string } } = { active: { id: 'u1_a' } };
jest.mock('../src/auth/session', () => ({ ...jest.requireActual('../src/auth/session'), useSession: () => mockSession }));
const mockPages: Record<string, unknown> = {};
jest.mock('../src/api/resource', () => ({
  useResource: (path: string | null) => {
    const key = path ? `${mockSession.active.id}:${path}` : null;
    return { data: key ? mockPages[key] : undefined, loading: false, error: undefined, refresh: async () => undefined, key };
  },
}));
const mockReadRows = jest.fn();
jest.mock('../src/features/tables/api', () => ({ ...jest.requireActual('../src/features/tables/api'), readRows: (...args: unknown[]) => mockReadRows(...args) }));

require('../src/i18n');
const api = jest.requireActual('../src/features/tables/api') as typeof import('../src/features/tables/api');
const { useRowPages } = require('../src/features/tables/hooks') as typeof import('../src/features/tables/hooks');

const row = (id: number) => ({ id, display_name: `Row ${id}`, values: {}, group: null, has_image: false });

test('a next page that lands after an account switch stays out of the new account rows', async () => {
  const path = api.rowsPath(12, {});
  mockPages[`u1_a:${path}`] = api.rowsFrom({ rows: [row(1)], next_cursor: 'c2', total: 2 });
  mockPages[`u2_b:${path}`] = api.rowsFrom({ rows: [row(7)], next_cursor: null, total: 1 });
  let land: (value: unknown) => void = () => undefined;
  mockReadRows.mockReturnValue(new Promise((resolve) => (land = resolve)));
  const hook = await renderHook(() => useRowPages(12, {}));
  let pending: Promise<void> = Promise.resolve();
  await act(async () => {
    pending = hook.result.current.loadMore();
  });
  mockSession.active = { id: 'u2_b' };
  await hook.rerender({});
  await act(async () => {
    land(api.rowsFrom({ rows: [row(2)], next_cursor: null, total: 2 }));
    await pending;
  });
  expect(hook.result.current.rows.map((one) => one.id)).toEqual([7]);
  mockSession.active = { id: 'u1_a' };
  await hook.rerender({});
  expect(hook.result.current.rows.map((one) => one.id)).toEqual([1, 2]);
});
