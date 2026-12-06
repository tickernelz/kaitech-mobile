import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { initialRoom, roomReducer, type RoomEvent, type RoomView } from '../src/features/kaispace/room/state';

jest.mock('../src/theme/reduceMotion', () => ({ useReduceMotion: () => true }));
jest.mock('react-native-worklets', () => ({ scheduleOnRN: (fn: (...args: unknown[]) => void, ...args: unknown[]) => fn(...args) }));
jest.mock('react-native-reanimated', () => {
  const { View } = require('react-native');
  const chain = (): unknown => new Proxy(() => undefined, { get: () => chain(), apply: () => chain() });
  return {
    __esModule: true,
    default: { View, createAnimatedComponent: (component: unknown) => component },
    Easing: chain(),
    useReducedMotion: () => true,
    useSharedValue: (value: unknown) => ({ get: () => value, set: () => undefined }),
    useAnimatedStyle: (style: () => object) => style(),
    withTiming: (value: unknown) => value,
  };
});
jest.mock('react-native-gesture-handler', () => {
  const { View } = require('react-native');
  const gesture = () => ({});
  return { GestureDetector: ({ children }: { children: unknown }) => <View>{children as never}</View>, usePanGesture: gesture, useTapGesture: gesture };
});
jest.mock('expo-secure-store', () => ({ WHEN_UNLOCKED_THIS_DEVICE_ONLY: 0, getItemAsync: async () => null, setItemAsync: async () => undefined, deleteItemAsync: async () => undefined }));
jest.mock('expo-sqlite/kv-store', () => ({ getItemSync: () => null, setItemSync: () => undefined, removeItemSync: () => undefined, getAllKeysSync: () => [] }));
const mockRouter = { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true };
jest.mock('expo-router', () => ({ useRouter: () => mockRouter, useLocalSearchParams: () => ({ slug: 'main-office' }) }));
jest.mock('../src/auth/session', () => ({ ...jest.requireActual('../src/auth/session'), useSession: () => ({ active: { id: 'u1_a' } }) }));
const mockRoom = {
  view: null as unknown as RoomView,
  toggle: jest.fn(),
  teleport: jest.fn(async () => undefined),
  retry: jest.fn(),
  takeBack: jest.fn(),
  requestRelease: jest.fn(async () => undefined),
  cancelRelease: jest.fn(),
  move: jest.fn(),
  stop: jest.fn(),
};
jest.mock('../src/features/kaispace/room/useRoom', () => ({
  useRoom: () => ({ ...mockRoom, here: mockRoom.view.here, motion: { spot: () => ({ x: { get: () => 0 }, y: { get: () => 0 } }) }, x: { get: () => 48, set: () => undefined }, y: { get: () => 48, set: () => undefined }, walking: { get: () => false, set: () => undefined } }),
}));
jest.mock('../src/features/kaispace/room/useWalker', () => ({ useWalker: () => ({ dx: { get: () => 0 }, dy: { get: () => 0 } }) }));

require('../src/i18n');
const { RoomScreen } = require('../src/features/kaispace/RoomScreen') as typeof import('../src/features/kaispace/RoomScreen');

const metrics = { frame: { x: 0, y: 0, width: 360, height: 800 }, insets: { top: 24, left: 0, right: 0, bottom: 16 } };
const framed = (element: React.ReactNode) => <SafeAreaProvider initialMetrics={metrics}>{element}</SafeAreaProvider>;
const tiles = Array.from({ length: 6 }, () => Array.from({ length: 8 }, () => ({ type: 'floor' })));
const zones = [
  { id: 'z1', name: 'Huddle Room', label: 'HUDDLE', type: 'meeting', x: 0, y: 0, width: 3, height: 3 },
  { id: 'z2', name: 'Studio', type: 'record', x: 5, y: 3, width: 3, height: 3 },
];
const player = (id: string, name: string, x: number, y: number, extra: object = {}) => ({ id, name, userId: 'u' + id, x, y, direction: 'down', color: '#225899', ...extra });

function viewOf(...events: RoomEvent[]): RoomView {
  return [{ type: 'connected', selfId: 'me' } as RoomEvent, ...events].reduce(roomReducer, initialRoom);
}

const joined = (...more: RoomEvent[]) =>
  viewOf({ type: 'state', payload: { name: 'Main Office', tiles, zones, players: [player('me', 'Ana', 48, 48), player('b', 'Budi', 130, 140, { handRaised: true }), player('c', 'Citra', 240, 160)] } }, ...more);

beforeEach(() => {
  for (const mock of [mockRoom.toggle, mockRoom.teleport, mockRoom.retry, mockRoom.takeBack, mockRoom.requestRelease, mockRoom.cancelRelease, mockRouter.back, mockRouter.replace]) mock.mockClear();
});

describe('KaiSpace room', () => {
  test('shows the map with everyone in it, how many are here, and my controls', async () => {
    mockRoom.view = joined();
    await render(framed(<RoomScreen />));
    expect(screen.getByText('Main Office')).toBeTruthy();
    expect(screen.getByText('3 people here')).toBeTruthy();
    expect(screen.getByTestId('kaispace-map')).toBeTruthy();
    expect(screen.getByTestId('kaispace-self')).toBeTruthy();
    expect(screen.getByTestId('kaispace-player-b-hand')).toBeTruthy();
    expect(screen.queryByTestId('kaispace-player-c-hand')).toBeNull();
    expect(screen.getByTestId('kaispace-hand').props.accessibilityLabel).toBe('Raise hand');
    expect(screen.getByTestId('kaispace-mic').props.accessibilityLabel).toBe('Turn mic on');
    expect(screen.getByTestId('kaispace-camera').props.accessibilityLabel).toBe('Turn camera on');
    await act(async () => fireEvent.press(screen.getByTestId('kaispace-hand')));
    expect(mockRoom.toggle).toHaveBeenCalledWith('hand');
  });

  test('a raised hand and an open mic show on my own buttons', async () => {
    mockRoom.view = joined({ type: 'toggled', toggle: 'hand', value: true }, { type: 'toggled', toggle: 'micMuted', value: false });
    await render(framed(<RoomScreen />));
    expect(screen.getByTestId('kaispace-hand').props.accessibilityLabel).toBe('Lower hand');
    expect(screen.getByTestId('kaispace-mic').props.accessibilityLabel).toBe('Turn mic off');
    expect(screen.getByTestId('kaispace-self-hand')).toBeTruthy();
  });

  test('the people sheet lists zones to teleport to and people with a raised hand first', async () => {
    mockRoom.view = joined({ type: 'zone', id: 'z1' });
    await render(framed(<RoomScreen />));
    await act(async () => fireEvent.press(screen.getByTestId('kaispace-people-open')));
    expect(screen.getByTestId('kaispace-zone-z1').props.accessibilityState).toMatchObject({ selected: true });
    expect(screen.getByTestId('kaispace-zone-z2').props.accessibilityLabel).toBe('Studio, 1 person');
    const people = screen.getAllByTestId(/^kaispace-person-/).map((row) => row.props.testID);
    expect(people).toEqual(['kaispace-person-me', 'kaispace-person-b', 'kaispace-person-c']);
    expect(screen.getByTestId('kaispace-person-b').props.accessibilityLabel).toBe('Budi, Not in a zone, Hand raised, Mic off, Camera off');
    await act(async () => fireEvent.press(screen.getByTestId('kaispace-zone-z2')));
    expect(mockRoom.teleport).toHaveBeenCalledWith(expect.objectContaining({ id: 'z2', name: 'Studio' }));
  });

  test('standing in a recorded zone says so, and a held guest can ask to enter', async () => {
    mockRoom.view = joined({ type: 'zone', id: 'z2' }, { type: 'recording', payload: { active: true, zoneId: 'z2' } }, { type: 'hold', payload: { held: true, pending: false } });
    await render(framed(<RoomScreen />));
    expect(screen.getByTestId('kaispace-zone-chip')).toHaveTextContent('In StudioBeing recorded');
    await act(async () => fireEvent.press(screen.getByTestId('kaispace-hold-ask')));
    expect(mockRoom.requestRelease).toHaveBeenCalled();
  });

  test('a dropped connection keeps the map under a reconnecting banner', async () => {
    mockRoom.view = joined({ type: 'lost' });
    await render(framed(<RoomScreen />));
    expect(screen.getByTestId('kaispace-room-reconnecting')).toHaveTextContent('Connection lost. Reconnecting…');
    expect(screen.getByTestId('kaispace-map')).toBeTruthy();
  });

  test('opening the account elsewhere leaves the room with a clear message and a way back', async () => {
    mockRoom.view = joined({ type: 'takenOver', superseded: false });
    await render(framed(<RoomScreen />));
    expect(screen.queryByTestId('kaispace-map')).toBeNull();
    expect(screen.getByText('KaiSpace is open somewhere else')).toBeTruthy();
    expect(screen.getByText('Your account joined KaiSpace from another phone or browser, so you left this room here.')).toBeTruthy();
    await act(async () => fireEvent.press(screen.getByTestId('kaispace-room-take-back')));
    expect(mockRoom.takeBack).toHaveBeenCalled();
    await act(async () => fireEvent.press(screen.getByTestId('kaispace-room-back')));
    expect(mockRouter.back).toHaveBeenCalled();
  });

  test('a refused join says why and offers a retry only when one can help', async () => {
    mockRoom.view = viewOf({ type: 'denied', payload: { reason: 'room-full' } });
    const view = await render(framed(<RoomScreen />));
    expect(screen.getByText('This room is full. Try again later.')).toBeTruthy();
    await act(async () => fireEvent.press(screen.getByTestId('kaispace-room-retry')));
    expect(mockRoom.retry).toHaveBeenCalled();
    mockRoom.view = viewOf({ type: 'denied', payload: { reason: 'not-found' } });
    await view.rerender(framed(<RoomScreen />));
    expect(screen.getByText('This room is gone, or you cannot open it.')).toBeTruthy();
    expect(screen.queryByTestId('kaispace-room-retry')).toBeNull();
  });

  test('a KaiSpace sign-in refusal reuses the lobby wording', async () => {
    mockRoom.view = viewOf({ type: 'failed', reason: 'team_only' });
    await render(framed(<RoomScreen />));
    expect(screen.getByText('KaiSpace is for team accounts only.')).toBeTruthy();
  });

  test('while joining it shows a loader, not an empty map', async () => {
    mockRoom.view = viewOf();
    await render(framed(<RoomScreen />));
    expect(screen.getByTestId('kaispace-room-loading')).toBeTruthy();
    expect(screen.queryByTestId('kaispace-joystick')).toBeNull();
  });
});
