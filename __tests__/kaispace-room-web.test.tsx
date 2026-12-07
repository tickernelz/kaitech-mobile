import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { BackHandler, Linking } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { backScript, embedEvent, roomUrl, signInScript, signOutScript, staysInRoom } from '../src/features/kaispace/web/embed';

type WebProps = {
  source: { uri: string };
  injectedJavaScriptBeforeContentLoaded: string;
  onMessage: (event: { nativeEvent: { data: string } }) => void;
  onShouldStartLoadWithRequest: (request: { url: string; isTopFrame?: boolean }) => boolean;
  onOpenWindow: (event: { nativeEvent: { targetUrl: string } }) => void;
  onLoadEnd: () => void;
};

const mockInject = jest.fn();
const mockWeb: { props: WebProps | null; mounts: number } = { props: null, mounts: 0 };
jest.mock('react-native-webview', () => {
  const React = require('react');
  const { View } = require('react-native');
  const WebView = React.forwardRef(function WebView(props: WebProps & { testID: string }, ref: unknown) {
    mockWeb.props = props;
    React.useEffect(() => {
      mockWeb.mounts += 1;
    }, []);
    React.useImperativeHandle(ref, () => ({ injectJavaScript: mockInject, reload: () => undefined }));
    return <View testID={props.testID} />;
  });
  return { WebView };
});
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
jest.mock('expo-secure-store', () => ({ WHEN_UNLOCKED_THIS_DEVICE_ONLY: 0, getItemAsync: async () => null, setItemAsync: async () => undefined, deleteItemAsync: async () => undefined }));
jest.mock('expo-sqlite/kv-store', () => ({ getItemSync: () => null, setItemSync: () => undefined, removeItemSync: () => undefined, getAllKeysSync: () => [] }));
const mockRouter = { back: jest.fn(), replace: jest.fn(), canGoBack: () => true };
let mockParams: Record<string, string> = { slug: 'main-office' };
jest.mock('expo-router', () => ({ useFocusEffect: require('./fixtures/focus').useFocusEffect, useRouter: () => mockRouter, useLocalSearchParams: () => mockParams, Stack: { Screen: () => null } }));
const { screenFocus } = require('./fixtures/focus') as typeof import('./fixtures/focus');
const mockAccount = { id: 'u1_a' };
jest.mock('../src/auth/session', () => ({ ...jest.requireActual('../src/auth/session'), useSession: () => ({ active: mockAccount }), getSession: () => ({ accounts: [mockAccount] }) }));
const mockSession = jest.fn();
jest.mock('../src/features/kaispace/session', () => ({ kaispaceSession: (...args: unknown[]) => mockSession(...args) }));
const mockNative = { startRoom: jest.fn((..._: unknown[]) => Promise.resolve(true)), stopRoom: jest.fn((_: string) => Promise.resolve(true)), takeRoomOpen: jest.fn(() => Promise.resolve(null as null | { slug: string; name: string; account: string })) };
const mockActions = new Set<(action: object) => void>();
jest.mock('../src/features/call/native', () => ({
  callNative: () => mockNative,
  onCallAction: (listener: (action: object) => void) => {
    mockActions.add(listener);
    return () => mockActions.delete(listener);
  },
}));
const mockConfirm = jest.fn((_: unknown) => Promise.resolve(true));
jest.mock('../src/ui/dialog', () => ({ confirm: (spec: unknown) => mockConfirm(spec) }));
jest.mock('../src/features/call/permissions', () => ({ ensureBluetooth: () => Promise.resolve(true), ensureNotifications: () => Promise.resolve(true) }));

require('../src/i18n');
const { RoomWebScreen } = require('../src/features/kaispace/RoomWebScreen') as typeof import('../src/features/kaispace/RoomWebScreen');

const metrics = { frame: { x: 0, y: 0, width: 360, height: 800 }, insets: { top: 24, left: 0, right: 0, bottom: 16 } };
const kai = (token: string) => ({ token, baseUrl: 'https://kaispace.example', user: { id: 'k1', displayName: 'Ana', accountRole: 'user' }, expiresAt: null });

async function open() {
  const view = await render(
    <SafeAreaProvider initialMetrics={metrics}>
      <RoomWebScreen />
    </SafeAreaProvider>,
  );
  await act(async () => undefined);
  return view;
}

async function say(message: object) {
  await act(async () => mockWeb.props!.onMessage({ nativeEvent: { data: JSON.stringify({ source: 'kaispace-embed', ...message }) } }));
  await act(async () => undefined);
}

let backPress: (() => boolean | null | undefined) | null = null;
const press = () => backPress!();

async function fromNative(action: object) {
  await act(async () => mockActions.forEach((listener) => listener({ type: 'room', ...action })));
  await act(async () => undefined);
}

beforeEach(() => {
  mockNative.startRoom.mockClear();
  mockNative.stopRoom.mockClear();
  mockConfirm.mockReset();
  mockInject.mockClear();
  mockRouter.back.mockClear();
  mockSession.mockReset();
  mockSession.mockResolvedValueOnce(kai('t1')).mockResolvedValueOnce(kai('t2')).mockResolvedValueOnce(kai('t3'));
  mockWeb.props = null;
  mockWeb.mounts = 0;
  mockParams = { slug: 'main-office' };
  backPress = null;
  screenFocus.focused = true;
  jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_, handler) => {
    backPress = () => handler({} as never);
    return { remove: () => undefined };
  });
});

describe('KaiSpace room in the web client', () => {
  test('opens the room in the KaiSpace web client, signed in before the page runs', async () => {
    await open();
    expect(mockSession).toHaveBeenCalledWith(mockAccount, undefined);
    expect(mockWeb.props!.source.uri).toBe('https://kaispace.example/login?join=main-office&embed=mobile');
    expect(mockWeb.props!.injectedJavaScriptBeforeContentLoaded).toBe(signInScript('t1'));
    expect(screen.getByTestId('kaispace-room-web')).toBeTruthy();
  });

  test('a push naming a zone opens the room in that zone, and an unusable zone is dropped', async () => {
    mockParams = { slug: 'main-office', zone: 'zone-7' };
    await open();
    expect(mockWeb.props!.source.uri).toBe('https://kaispace.example/login?join=main-office&embed=mobile&zone=zone-7');
  });

  test('a zone that is not a KaiSpace zone id never reaches the page', async () => {
    mockParams = { slug: 'main-office', zone: 'a&embed=x' };
    await open();
    expect(mockWeb.props!.source.uri).toBe('https://kaispace.example/login?join=main-office&embed=mobile');
  });

  test('leaving in the web client signs the page out and closes the room', async () => {
    await open();
    await say({ type: 'left' });
    expect(mockInject).toHaveBeenCalledWith(signOutScript);
    expect(mockRouter.back).toHaveBeenCalledTimes(1);
  });

  test('another tab taking the session over offers to use KaiSpace here with the same token', async () => {
    await open();
    await say({ type: 'taken_over' });
    expect(screen.getByText('KaiSpace is open somewhere else')).toBeTruthy();
    expect(screen.queryByTestId('kaispace-room-web')).toBeNull();
    await act(async () => fireEvent.press(screen.getByTestId('kaispace-room-take-back')));
    await act(async () => undefined);
    expect(mockSession).toHaveBeenLastCalledWith(mockAccount, undefined);
    expect(mockWeb.props!.injectedJavaScriptBeforeContentLoaded).toBe(signInScript('t2'));
  });

  test('a newer sign-in elsewhere asks for a new token when the person takes KaiSpace back', async () => {
    await open();
    const onMessage = mockWeb.props!.onMessage;
    await say({ type: 'session_ended', reason: 'superseded' });
    await act(async () => onMessage({ nativeEvent: { data: JSON.stringify({ source: 'kaispace-embed', type: 'session_ended', reason: 'expired' }) } }));
    expect(mockSession).toHaveBeenCalledTimes(1);
    expect(screen.getByText('KaiSpace is open somewhere else')).toBeTruthy();
    await act(async () => fireEvent.press(screen.getByTestId('kaispace-room-take-back')));
    await act(async () => undefined);
    expect(mockSession).toHaveBeenLastCalledWith(mockAccount, 't1');
  });

  test('an expired token is renewed once without asking, then shown as signed out', async () => {
    await open();
    await say({ type: 'session_ended', reason: 'expired' });
    expect(mockSession).toHaveBeenLastCalledWith(mockAccount, 't1');
    expect(mockWeb.props!.injectedJavaScriptBeforeContentLoaded).toBe(signInScript('t2'));
    await say({ type: 'session_ended', reason: 'expired' });
    expect(mockSession).toHaveBeenCalledTimes(2);
    expect(screen.getByText('KaiSpace signed you out. Try again to sign in.')).toBeTruthy();
    await act(async () => fireEvent.press(screen.getByTestId('kaispace-room-retry')));
    await act(async () => undefined);
    expect(mockSession).toHaveBeenLastCalledWith(mockAccount, 't2');
  });

  test('a renewal is allowed again once the room was ready', async () => {
    await open();
    await say({ type: 'session_ended', reason: 'expired' });
    await say({ type: 'ready' });
    await say({ type: 'session_ended', reason: 'expired' });
    expect(mockSession).toHaveBeenCalledTimes(3);
    expect(mockSession).toHaveBeenLastCalledWith(mockAccount, 't2');
  });

  test('being removed shows what the web client said, and the room is gone when it cannot be found', async () => {
    await open();
    await say({ type: 'removed', reason: 'kicked', message: 'Kamu dikeluarkan dari room ini oleh Budi.' });
    expect(screen.getByText('You left this room')).toBeTruthy();
    expect(screen.getByText('Kamu dikeluarkan dari room ini oleh Budi.')).toBeTruthy();
    expect(mockInject).toHaveBeenCalledWith(signOutScript);
    await act(async () => fireEvent.press(screen.getByTestId('kaispace-room-back')));
    expect(mockRouter.back).toHaveBeenCalledTimes(1);
  });

  test('a room that does not exist says so', async () => {
    await open();
    await say({ type: 'fatal', reason: 'room_not_found' });
    expect(screen.getByText('This room is gone, or you cannot open it.')).toBeTruthy();
  });

  test('the back button goes to the web client once it answers, and leaves while it has not', async () => {
    await open();
    expect(press()).toBe(false);
    await say({ type: 'ready' });
    expect(press()).toBe(true);
    expect(mockInject).toHaveBeenLastCalledWith(backScript);
  });

  test('the back button is not taken while another screen covers the room', async () => {
    screenFocus.focused = false;
    await open();
    await say({ type: 'ready' });
    expect(backPress).toBeNull();
  });

  test('pages of other sites open outside the app', async () => {
    const opened = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    await open();
    expect(mockWeb.props!.onShouldStartLoadWithRequest({ url: 'https://kaispace.example/@kaitech?join=main-office&embed=mobile' })).toBe(true);
    expect(mockWeb.props!.onShouldStartLoadWithRequest({ url: 'https://docs.example/manual' })).toBe(false);
    expect(opened).toHaveBeenCalledWith('https://docs.example/manual');
    expect(mockWeb.props!.onShouldStartLoadWithRequest({ url: 'https://www.youtube.com/embed/x', isTopFrame: false })).toBe(true);
    expect(opened).toHaveBeenCalledTimes(1);
    mockWeb.props!.onOpenWindow({ nativeEvent: { targetUrl: 'https://meet.example/abc' } });
    expect(opened).toHaveBeenLastCalledWith('https://meet.example/abc');
    mockWeb.props!.onOpenWindow({ nativeEvent: { targetUrl: 'javascript:alert(1)' } });
    expect(opened).toHaveBeenCalledTimes(2);
    opened.mockRestore();
  });
});

describe('KaiSpace embed bridge', () => {
  test('room address carries the room and the embed mode', () => {
    expect(roomUrl('https://kaispace.example/office', 'a b&c')).toBe('https://kaispace.example/office/login?join=a%20b%26c&embed=mobile');
    expect(roomUrl('https://kaispace.example', 'hq', 'z:1')).toBe('https://kaispace.example/login?join=hq&embed=mobile&zone=z%3A1');
  });

  test('only the KaiSpace origin stays in the room', () => {
    expect(staysInRoom('https://KaiSpace.example/x', 'https://kaispace.example')).toBe(true);
    expect(staysInRoom('https://kaispace.example.evil.test/', 'https://kaispace.example')).toBe(false);
    expect(staysInRoom('http://kaispace.example/', 'https://kaispace.example')).toBe(false);
    expect(staysInRoom('blob:https://kaispace.example/1', 'https://kaispace.example')).toBe(true);
  });

  test('the token is written as a string literal the page cannot be tricked by', () => {
    expect(signInScript("a'b\"c")).toBe('try{localStorage.setItem(\'vm_token\',"a\'b\\"c");}catch(e){}true;');
  });

  test('only well-formed messages from the KaiSpace page are read', () => {
    expect(embedEvent(JSON.stringify({ source: 'kaispace-embed', type: 'left' }))).toEqual({ type: 'left' });
    expect(embedEvent(JSON.stringify({ source: 'other', type: 'left' }))).toBeNull();
    expect(embedEvent(JSON.stringify({ source: 'kaispace-embed', type: 'navigate' }))).toBeNull();
    expect(embedEvent(JSON.stringify({ source: 'kaispace-embed', type: 'session_ended', reason: 'whatever' }))).toBeNull();
    expect(embedEvent(JSON.stringify({ source: 'kaispace-embed', type: 'removed', reason: 'kicked', message: 7 }))).toEqual({ type: 'removed', reason: 'kicked', message: '' });
    expect(embedEvent('not json')).toBeNull();
    expect(embedEvent('[1]')).toBeNull();
  });
});

describe('KaiSpace room in the background', () => {
  test('keeps the person in the room through the native service while the room is open', async () => {
    const view = await open();
    expect(mockNative.startRoom).toHaveBeenCalledWith('main-office', '', 'u1_a', 'https://kaispace.example');
    expect(mockNative.stopRoom).not.toHaveBeenCalled();
    await say({ type: 'left' });
    await act(async () => view.unmount());
    expect(mockNative.stopRoom).toHaveBeenCalledTimes(1);
    expect(mockNative.stopRoom).toHaveBeenCalledWith('main-office');
  });

  test('the Android background limit takes the person out of the room and offers to go back in', async () => {
    await open();
    await fromNative({ action: 'timeout', slug: 'main-office' });
    expect(screen.queryByTestId('kaispace-room-web')).toBeNull();
    expect(screen.getByText('You left the room')).toBeTruthy();
    expect(mockInject).toHaveBeenCalledWith(signOutScript);
    expect(mockNative.stopRoom).toHaveBeenCalledTimes(1);
    await act(async () => fireEvent.press(screen.getByTestId('kaispace-room-rejoin')));
    await act(async () => undefined);
    expect(screen.getByTestId('kaispace-room-web')).toBeTruthy();
    expect(mockNative.startRoom).toHaveBeenCalledTimes(2);
  });

  test('a limit reached for another room leaves this one open', async () => {
    await open();
    await fromNative({ action: 'timeout', slug: 'other-room' });
    expect(screen.getByTestId('kaispace-room-web')).toBeTruthy();
  });

  test('Leave room on the notification closes the room', async () => {
    await open();
    await fromNative({ action: 'leave', slug: 'main-office' });
    expect(mockRouter.back).toHaveBeenCalledTimes(1);
  });

  test('tapping the notification after the limit opens the room again', async () => {
    const { reopenRoom } = require('../src/features/kaispace/web/presence') as typeof import('../src/features/kaispace/web/presence');
    await open();
    await fromNative({ action: 'timeout', slug: 'main-office' });
    await act(async () => reopenRoom('main-office'));
    await act(async () => undefined);
    expect(screen.getByTestId('kaispace-room-web')).toBeTruthy();
  });
});

describe('KaiSpace room and a lab0 call share one microphone', () => {
  test('entering during a call asks first, and staying in the call goes back without opening the room', async () => {
    const { holdLive } = require('../src/features/call/exclusive') as typeof import('../src/features/call/exclusive');
    const end = jest.fn(() => Promise.resolve());
    const release = holdLive('call', { live: () => true, end });
    mockConfirm.mockResolvedValueOnce(false);
    await open();
    release();
    expect(mockConfirm).toHaveBeenCalledWith(expect.objectContaining({ title: 'End the call?' }));
    expect(end).not.toHaveBeenCalled();
    expect(mockSession).not.toHaveBeenCalled();
    expect(mockRouter.back).toHaveBeenCalledTimes(1);
  });

  test('ending the call when asked opens the room', async () => {
    const { holdLive } = require('../src/features/call/exclusive') as typeof import('../src/features/call/exclusive');
    let calling = true;
    const release = holdLive('call', { live: () => calling, end: async () => void (calling = false) });
    mockConfirm.mockResolvedValueOnce(true);
    await open();
    release();
    expect(calling).toBe(false);
    expect(screen.getByTestId('kaispace-room-web')).toBeTruthy();
  });

  test('a call taking the microphone takes the person out of the room and lets them go back in', async () => {
    const { claimLive } = require('../src/features/call/exclusive') as typeof import('../src/features/call/exclusive');
    await open();
    mockConfirm.mockResolvedValueOnce(true);
    let claimed = false;
    await act(async () => void (claimed = await claimLive('call')));
    await act(async () => undefined);
    expect(claimed).toBe(true);
    expect(mockConfirm).toHaveBeenCalledWith(expect.objectContaining({ title: 'Leave the KaiSpace room?' }));
    expect(screen.queryByTestId('kaispace-room-web')).toBeNull();
    expect(screen.getByText('You left the room for a call')).toBeTruthy();
    expect(mockNative.stopRoom).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('kaispace-room-rejoin')).toBeTruthy();
  });
});

describe('KaiSpace room opened from a notification', () => {
  const { RoomRuntime } = require('../src/features/kaispace/RoomRuntime') as typeof import('../src/features/kaispace/RoomRuntime');
  const mockNavigate = jest.fn();

  beforeEach(() => {
    mockNavigate.mockClear();
    (mockRouter as unknown as { navigate: jest.Mock }).navigate = mockNavigate;
  });

  test.each([
    ['the account that left the room', 'u1_a', 1],
    ['no account', '', 0],
    ['another account', 'u2_b', 0],
  ])('opens the room only for %s', async (_, account, opened) => {
    mockNative.takeRoomOpen.mockResolvedValueOnce({ slug: 'main-office', name: 'Main office', account });
    await render(<RoomRuntime account={mockAccount as never} />);
    await act(async () => undefined);
    expect(mockNavigate).toHaveBeenCalledTimes(opened);
  });
});
