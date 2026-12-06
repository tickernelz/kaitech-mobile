import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { AppState, type AppStateStatus } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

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
    useAnimatedProps: (props: () => object) => props(),
    withTiming: (value: unknown) => value,
    withSpring: (value: unknown) => value,
  };
});
jest.mock('expo-secure-store', () => ({ WHEN_UNLOCKED_THIS_DEVICE_ONLY: 0, getItemAsync: async () => null, setItemAsync: async () => undefined, deleteItemAsync: async () => undefined }));
jest.mock('expo-sqlite/kv-store', () => ({ getItemSync: () => null, setItemSync: () => undefined, removeItemSync: () => undefined, getAllKeysSync: () => [] }));
jest.mock('expo-network', () => require('./fixtures/network').expoNetwork);
const mockRouter = { push: jest.fn(), back: jest.fn(), replace: jest.fn(), dismissTo: jest.fn(), navigate: jest.fn(), setParams: jest.fn(), canGoBack: () => true };
jest.mock('expo-router', () => {
  const { useEffect } = require('react');
  return { useRouter: () => mockRouter, useLocalSearchParams: () => ({ slug: '123456' }), useFocusEffect: (effect: () => (() => void) | undefined) => useEffect(() => effect(), [effect]) };
});
const mockAccount = { id: 'u1_a', name: 'Ana', partnerId: 3, userId: 9, origin: 'https://lab0.test', db: 'lab0' };
jest.mock('../src/auth/session', () => ({ ...jest.requireActual('../src/auth/session'), useSession: () => ({ active: mockAccount }) }));
type State = { data?: unknown; error?: unknown; loading?: boolean };
let mockState: Record<string, State> = {};
const mockRefresh = jest.fn(async () => undefined);
const mockLoad = jest.fn(async (_key: string, fetcher: () => Promise<unknown>) => void (await fetcher().catch(() => undefined)));
jest.mock('../src/api/resource', () => ({
  useResource: (path: string | null) => ({ data: undefined, error: undefined, loading: false, ...(path ? mockState[path] : {}), refresh: mockRefresh, key: path ? 'u1_a:' + path : null }),
  load: (key: string, fetcher: () => Promise<unknown>) => mockLoad(key, fetcher),
}));
const mockCreate = jest.fn();
const mockReadLobby = jest.fn(async () => ({ rooms: [], canCreate: false }));
jest.mock('../src/features/kaispace/api', () => ({
  ...jest.requireActual('../src/features/kaispace/api'),
  createRoom: (...args: unknown[]) => mockCreate(...args),
  readLobby: (...args: unknown[]) => mockReadLobby(...(args as [])),
}));
const mockPrompt = jest.fn();
jest.mock('../src/ui/dialog', () => ({ ...jest.requireActual('../src/ui/dialog'), prompt: (...args: unknown[]) => mockPrompt(...args) }));
const mockFailure = jest.fn();
jest.mock('../src/ui/undo', () => ({ ...jest.requireActual('../src/ui/undo'), showFailure: (label: string) => mockFailure(label) }));

require('../src/i18n');
const { ApiError } = jest.requireActual('../src/api/odoo') as typeof import('../src/api/odoo');
const { lobbyPath } = jest.requireActual('../src/features/kaispace/api') as typeof import('../src/features/kaispace/api');
const network = require('./fixtures/network') as typeof import('./fixtures/network');
const { LobbyScreen } = require('../src/features/kaispace/LobbyScreen') as typeof import('../src/features/kaispace/LobbyScreen');
const { RoomScreen } = require('../src/features/kaispace/RoomScreen') as typeof import('../src/features/kaispace/RoomScreen');
const { roomPath } = jest.requireActual('../src/features/kaispace/api') as typeof import('../src/features/kaispace/api');

const metrics = { frame: { x: 0, y: 0, width: 360, height: 800 }, insets: { top: 24, left: 0, right: 0, bottom: 16 } };
const framed = (element: React.ReactNode) => <SafeAreaProvider initialMetrics={metrics}>{element}</SafeAreaProvider>;
const room = (slug: string, playerCount: number) => ({ id: 'id' + slug, name: 'Room ' + slug, slug, playerCount, maxPlayers: 50, ownerName: 'Budi' });
const lobby = (rooms: ReturnType<typeof room>[], canCreate = false) => ({ [lobbyPath]: { data: { rooms, canCreate } } });

let appStateListener: ((next: AppStateStatus) => void) | null = null;

beforeEach(() => {
  for (const mock of [mockRouter.push, mockRefresh, mockLoad, mockCreate, mockReadLobby, mockPrompt, mockFailure]) mock.mockClear();
  mockState = {};
  network.setNetwork({ isConnected: true, isInternetReachable: true });
  Object.defineProperty(AppState, 'currentState', { value: 'active', configurable: true });
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, listener) => {
    appStateListener = listener as (next: AppStateStatus) => void;
    return { remove: () => undefined } as ReturnType<typeof AppState.addEventListener>;
  });
});

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe('KaiSpace lobby', () => {
  test('lists every room with who is online now and opens the one tapped', async () => {
    mockState = lobby([room('111111', 0), room('222222', 4)]);
    await render(framed(<LobbyScreen />));
    expect(screen.getByTestId('kaispace-rooms-title')).toHaveTextContent('2 rooms');
    expect(screen.getByTestId('kaispace-room-222222')).toHaveTextContent('4 online of 50', { exact: false });
    expect(screen.getByTestId('kaispace-room-222222').props.accessibilityRole).toBe('button');
    await act(async () => fireEvent.press(screen.getByTestId('kaispace-room-111111')));
    expect(mockRouter.push).toHaveBeenCalledWith({ pathname: '/kaispace/[slug]', params: { slug: '111111' } });
  });

  test('quick join opens the busiest room', async () => {
    mockState = lobby([room('111111', 1), room('222222', 6), room('333333', 2)]);
    await render(framed(<LobbyScreen />));
    await act(async () => fireEvent.press(screen.getByTestId('kaispace-quick-join')));
    expect(mockRouter.push).toHaveBeenCalledWith({ pathname: '/kaispace/[slug]', params: { slug: '222222' } });
  });

  test('a member sees no create button and an empty lobby says an admin creates rooms', async () => {
    mockState = lobby([]);
    await render(framed(<LobbyScreen />));
    expect(screen.queryByTestId('kaispace-create')).toBeNull();
    expect(screen.getByTestId('kaispace-empty')).toHaveTextContent('A room shows up here once an admin creates one.', { exact: false });
    await act(async () => fireEvent.press(screen.getByTestId('kaispace-quick-join')));
    expect(mockRouter.push).not.toHaveBeenCalled();
  });

  test('an admin creates a room by name and lands in it', async () => {
    mockState = lobby([], true);
    mockPrompt.mockResolvedValueOnce('  Standup  ');
    mockCreate.mockResolvedValueOnce(room('444444', 0));
    await render(framed(<LobbyScreen />));
    expect(screen.getByTestId('kaispace-empty')).toHaveTextContent('Create the first room for your team.', { exact: false });
    await act(async () => fireEvent.press(screen.getByTestId('kaispace-create')));
    expect(mockCreate).toHaveBeenCalledWith(mockAccount, '  Standup  ');
    expect(mockRouter.push).toHaveBeenCalledWith({ pathname: '/kaispace/[slug]', params: { slug: '444444' } });
  });

  test('a refused create tells why and stays on the lobby', async () => {
    mockState = lobby([], true);
    mockPrompt.mockResolvedValueOnce('Standup');
    mockCreate.mockRejectedValueOnce(new ApiError('forbidden', 403));
    await render(framed(<LobbyScreen />));
    await act(async () => fireEvent.press(screen.getByTestId('kaispace-create')));
    expect(mockFailure).toHaveBeenCalledWith('Only KaiSpace admins can do this.');
    expect(mockRouter.push).not.toHaveBeenCalled();
  });

  test.each([
    ['kaispace_not_configured', 503, 'KaiSpace is not set up on this server yet. Ask your admin.'],
    ['account_inactive', 403, 'Your KaiSpace account is turned off. Ask your admin.'],
    ['team_only', 403, 'KaiSpace is for team accounts only.'],
    ['seat_limit', 403, 'KaiSpace has no free seat for a new account. Ask your admin.'],
    ['login_not_email', 409, 'Your lab0 sign-in is not an email address, so KaiSpace cannot match it. Ask your admin.'],
  ])('%s explains itself and offers no pointless retry', async (code, status, text) => {
    mockState = { [lobbyPath]: { error: new ApiError(code, status) } };
    await render(framed(<LobbyScreen />));
    expect(screen.getByTestId('kaispace-empty')).toHaveTextContent(text, { exact: false });
    expect(screen.queryByTestId('kaispace-retry')).toBeNull();
  });

  test('a rejected ticket offers a retry that asks for a new one', async () => {
    mockState = { [lobbyPath]: { error: new ApiError('invalid_ticket', 401) } };
    await render(framed(<LobbyScreen />));
    expect(screen.getByTestId('kaispace-empty')).toHaveTextContent('Could not sign in to KaiSpace. Try again.', { exact: false });
    await act(async () => fireEvent.press(screen.getByTestId('kaispace-retry')));
    expect(mockLoad).toHaveBeenCalledWith('u1_a:' + lobbyPath, expect.any(Function));
    expect(mockReadLobby).toHaveBeenCalledWith(mockAccount, true);
  });

  test('a session taken by another device keeps the list and asks before taking it back', async () => {
    mockState = { [lobbyPath]: { data: { rooms: [room('111111', 2)], canCreate: false }, error: new ApiError('kaispace_superseded', 401) } };
    await render(framed(<LobbyScreen />));
    expect(screen.getByTestId('kaispace-banner')).toHaveTextContent('KaiSpace is open on another device.', { exact: false });
    expect(screen.getByTestId('kaispace-room-111111')).toBeTruthy();
    await act(async () => fireEvent.press(screen.getByTestId('kaispace-banner-retry')));
    expect(mockReadLobby).toHaveBeenCalledWith(mockAccount, true);
  });

  test('offline with nothing loaded shows the offline state', async () => {
    network.setNetwork({ isConnected: false, isInternetReachable: false });
    mockState = { [lobbyPath]: { error: new (jest.requireActual('../src/auth/errors').AppError)('network') } };
    await render(framed(<LobbyScreen />));
    expect(screen.getByTestId('kaispace-offline')).toBeTruthy();
  });

  test('offline with a loaded list keeps it under the offline banner', async () => {
    network.setNetwork({ isConnected: false, isInternetReachable: false });
    mockState = lobby([room('111111', 2)]);
    await render(framed(<LobbyScreen />));
    expect(screen.getByTestId('kaispace-connection-offline')).toBeTruthy();
    expect(screen.getByTestId('kaispace-room-111111')).toBeTruthy();
  });
});

describe('online counts refresh while the lobby is on screen', () => {
  test('every 20 seconds, paused in the background, stopped once the screen is gone', async () => {
    jest.useFakeTimers();
    mockState = lobby([room('111111', 2)]);
    const view = await render(framed(<LobbyScreen />));
    mockRefresh.mockClear();
    await act(async () => jest.advanceTimersByTime(20_000));
    expect(mockRefresh).toHaveBeenCalledTimes(1);
    await act(async () => appStateListener?.('background'));
    await act(async () => jest.advanceTimersByTime(60_000));
    expect(mockRefresh).toHaveBeenCalledTimes(1);
    await act(async () => appStateListener?.('active'));
    expect(mockRefresh).toHaveBeenCalledTimes(2);
    await act(async () => jest.advanceTimersByTime(20_000));
    expect(mockRefresh).toHaveBeenCalledTimes(3);
    await view.unmount();
    await act(async () => jest.advanceTimersByTime(60_000));
    expect(mockRefresh).toHaveBeenCalledTimes(3);
  });

  test.each([
    ['the lobby', () => <LobbyScreen />, lobbyPath],
    ['a room', () => <RoomScreen />, roomPath('123456')],
  ])('%s stops asking for tickets after a refusal a retry cannot change', async (_name, screenOf, path) => {
    jest.useFakeTimers();
    mockState = { [path]: { error: new ApiError('team_only', 403) } };
    await render(framed(screenOf()));
    mockRefresh.mockClear();
    await act(async () => jest.advanceTimersByTime(60_000));
    expect(mockRefresh).not.toHaveBeenCalled();
    mockState = { [path]: { error: new ApiError('invalid_ticket', 401) } };
    await screen.rerender(framed(screenOf()));
    await act(async () => jest.advanceTimersByTime(20_000));
    expect(mockRefresh).toHaveBeenCalledTimes(1);
  });

  test('no refresh is attempted while the phone is offline', async () => {
    jest.useFakeTimers();
    mockState = lobby([room('111111', 2)]);
    await render(framed(<LobbyScreen />));
    await act(async () => network.setNetwork({ isConnected: false, isInternetReachable: false }));
    mockRefresh.mockClear();
    await act(async () => jest.advanceTimersByTime(40_000));
    expect(mockRefresh).not.toHaveBeenCalled();
  });
});
