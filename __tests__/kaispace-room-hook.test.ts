import { act, renderHook } from '@testing-library/react-native';
import type { RoomNotice } from '../src/features/kaispace/room/connection';
import type { RoomEvent } from '../src/features/kaispace/room/state';

jest.mock('react-native-reanimated', () => {
  const { useRef } = require('react') as typeof import('react');
  const { View } = require('react-native');
  const chain = (): unknown => new Proxy(() => undefined, { get: () => chain(), apply: () => chain() });
  return {
    __esModule: true,
    default: { View, createAnimatedComponent: (component: unknown) => component },
    Easing: chain(),
    useAnimatedStyle: (style: () => object) => style(),
    withTiming: (value: unknown) => value,
    makeMutable: (initial: unknown) => {
      const holder = { value: initial, get: () => holder.value, set: (next: unknown) => void (holder.value = next) };
      return holder;
    },
    useSharedValue: (initial: unknown) => {
      const box = useRef<{ value: unknown; get: () => unknown; set: (next: unknown) => void } | null>(null);
      if (!box.current) {
        const holder = { value: initial, get: () => holder.value, set: (next: unknown) => void (holder.value = next) };
        box.current = holder;
      }
      return box.current;
    },
  };
});
const mockGlides: unknown[] = [];
jest.mock('react-native-worklets', () => ({ scheduleOnUI: (fn: (...args: unknown[]) => void, ...args: unknown[]) => { mockGlides.push(args); fn(...args); } }));
jest.mock('../src/ui/undo', () => ({ showNotice: jest.fn() }));
jest.mock('expo-secure-store', () => ({ WHEN_UNLOCKED_THIS_DEVICE_ONLY: 0, getItemAsync: async () => null, setItemAsync: async () => undefined, deleteItemAsync: async () => undefined }));
jest.mock('expo-sqlite/kv-store', () => ({ getItemSync: () => null, setItemSync: () => undefined, removeItemSync: () => undefined, getAllKeysSync: () => [] }));
jest.mock('../src/features/kaispace/session', () => ({
  kaispaceSession: jest.fn(async () => ({ token: 'tok', baseUrl: 'https://kaispace.test', user: { id: 'u1', displayName: 'Ana', accountRole: 'member' }, expiresAt: null })),
  kaispaceRequest: jest.fn(async () => ({ user: {} })),
}));
type Link = { dispatch: (event: RoomEvent) => void; notify: (notice: RoomNotice) => void; teleportTo: jest.Mock; zoneExit: jest.Mock; zoneEnter: jest.Mock; mic: jest.Mock; close: jest.Mock };
const mockLinks: Link[] = [];
jest.mock('../src/features/kaispace/room/connection', () => ({
  RoomConnection: class {
    teleportTo = jest.fn();
    zoneExit = jest.fn();
    zoneEnter = jest.fn();
    mic = jest.fn();
    close = jest.fn();
    dispatch: unknown;
    notify: unknown;
    constructor(...args: unknown[]) {
      this.dispatch = args[1];
      this.notify = args[2];
      mockLinks.push(this as never);
    }
    start() {}
  },
}));

require('../src/i18n');
const { useRoom, rosterFlushMs } = require('../src/features/kaispace/room/useRoom') as typeof import('../src/features/kaispace/room/useRoom');
const { drainMs } = require('../src/features/kaispace/room/motion') as typeof import('../src/features/kaispace/room/motion');
const { showNotice } = require('../src/ui/undo') as { showNotice: jest.Mock };

const account = { id: 'u1_a', name: 'Ana', partnerId: 3, userId: 9, origin: 'https://lab0.test', db: 'lab0' } as never;
const tiles = Array.from({ length: 6 }, () => Array.from({ length: 8 }, () => ({ type: 'floor' })));
const zones = [{ id: 'ceo', name: 'CEO Office', type: 'general', x: 2, y: 2, width: 2, height: 2 }];
const at = (tile: number) => tile * 32 + 16;

async function joined(players: object[]) {
  const hook = await renderHook(() => useRoom(account, 'main-office'));
  await act(async () => undefined);
  const link = mockLinks.at(-1)!;
  await act(async () => {
    link.dispatch({ type: 'connected', selfId: 'me' });
    link.dispatch({ type: 'state', payload: { name: 'Main', tiles, zones, players } });
  });
  return { hook, link };
}

const me = (x: number, y: number) => ({ id: 'me', name: 'Ana', x, y, direction: 'down' });

beforeEach(() => {
  mockLinks.length = 0;
  mockGlides.length = 0;
  showNotice.mockClear();
});

afterEach(() => jest.useRealTimers());

describe('useRoom', () => {
  test('moves of other people reach the UI thread in one call per 50 ms and the screen state once per second, not once per packet', async () => {
    jest.useFakeTimers();
    const { hook, link } = await joined([me(at(0), at(0)), { id: 'b', name: 'Budi', x: at(5), y: at(5), direction: 'down' }]);
    const before = hook.result.current.view;
    await act(async () => {
      for (let seq = 1; seq <= 5; seq++) link.dispatch({ type: 'moved', payload: { id: 'b', x: at(5) - seq, y: at(5), seq } });
    });
    expect(hook.result.current.view).toBe(before);
    expect(mockGlides).toHaveLength(0);
    await act(async () => jest.advanceTimersByTime(drainMs));
    expect(mockGlides).toHaveLength(1);
    expect(hook.result.current.motion.spot('b').x.get()).toBe(at(5) - 5);
    await act(async () => link.dispatch({ type: 'moved', payload: { id: 'b', x: 1, y: 1, seq: 2 } }));
    await act(async () => jest.advanceTimersByTime(drainMs));
    expect(mockGlides).toHaveLength(1);
    expect(hook.result.current.motion.spot('b').x.get()).toBe(at(5) - 5);
    await act(async () => jest.advanceTimersByTime(rosterFlushMs));
    expect(hook.result.current.view.players.b.x).toBe(at(5) - 5);
  });

  test('another event flushes waiting moves first, so the order of the server stays', async () => {
    const { hook, link } = await joined([me(at(0), at(0)), { id: 'b', name: 'Budi', x: at(5), y: at(5), direction: 'down' }]);
    await act(async () => {
      link.dispatch({ type: 'moved', payload: { id: 'b', x: 100, y: 100, seq: 1 } });
      link.dispatch({ type: 'left', payload: 'b' });
    });
    expect(hook.result.current.view.players.b).toBeUndefined();
  });

  test('a finished zone slot walks me out to a free tile outside it and says so', async () => {
    const { hook, link } = await joined([me(at(2), at(2))]);
    expect(link.zoneEnter).toHaveBeenCalledWith('ceo');
    await act(async () => link.notify({ kind: 'zoneEnded', zoneId: 'ceo', name: 'CEO Office', nudge: true }));
    expect(link.teleportTo).toHaveBeenCalledWith(at(2), at(1), 'down');
    expect(showNotice).toHaveBeenCalledWith('Your time in CEO Office has ended.');
    await act(async () => link.dispatch({ type: 'teleported', payload: { id: 'me', x: at(2), y: at(1), direction: 'down' } }));
    expect(link.zoneExit).toHaveBeenCalledWith('ceo');
    expect(hook.result.current.here).toBeNull();
  });

  test('a zone slot that ends without a push-out only tells me', async () => {
    const { link } = await joined([me(at(2), at(2))]);
    await act(async () => link.notify({ kind: 'zoneEnded', zoneId: 'ceo', name: 'CEO Office', nudge: false }));
    expect(link.teleportTo).not.toHaveBeenCalled();
    expect(link.zoneExit).not.toHaveBeenCalled();
  });

  test('an admin muting me turns my mic flag off on the server and on screen', async () => {
    const { hook, link } = await joined([{ ...me(at(0), at(0)), micMuted: false }]);
    await act(async () => link.notify({ kind: 'muted', by: 'Sari' }));
    expect(link.mic).toHaveBeenCalledWith(true);
    expect(hook.result.current.view.players.me.micMuted).toBe(true);
    expect(showNotice).toHaveBeenCalledWith('Sari turned your mic off.');
  });

  test('an expired token on a later reconnect is renewed once more instead of failing', async () => {
    const { hook, link } = await joined([me(at(0), at(0))]);
    await act(async () => link.dispatch({ type: 'failed', reason: 'invalid_token' }));
    await act(async () => undefined);
    const second = mockLinks.at(-1)!;
    expect(second).not.toBe(link);
    await act(async () => {
      second.dispatch({ type: 'connected', selfId: 'me' });
      second.dispatch({ type: 'state', payload: { name: 'Main', tiles, zones, players: [me(at(0), at(0))] } });
      second.dispatch({ type: 'failed', reason: 'invalid_token' });
    });
    await act(async () => undefined);
    expect(mockLinks.length).toBe(3);
    expect(hook.result.current.view.status).not.toBe('failed');
  });
});
