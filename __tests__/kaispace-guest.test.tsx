import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { BackHandler } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

type WebProps = {
  source: { uri: string };
  injectedJavaScriptBeforeContentLoaded: string;
  sharedCookiesEnabled: boolean;
  onMessage: (event: { nativeEvent: { data: string } }) => void;
};

const mockInject = jest.fn();
const mockWeb: { props: WebProps | null } = { props: null };
jest.mock('react-native-webview', () => {
  const React = require('react');
  const { View } = require('react-native');
  const WebView = React.forwardRef(function WebView(props: WebProps & { testID: string }, ref: unknown) {
    mockWeb.props = props;
    React.useImperativeHandle(ref, () => ({ injectJavaScript: mockInject, reload: () => undefined }));
    return <View testID={props.testID} />;
  });
  return { WebView };
});
jest.mock('expo-constants', () => ({ __esModule: true, default: { expoConfig: { extra: {} } } }));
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
const mockSecure = { setItemAsync: jest.fn(async () => undefined) };
jest.mock('expo-secure-store', () => ({ WHEN_UNLOCKED_THIS_DEVICE_ONLY: 0, getItemAsync: async () => null, setItemAsync: (...args: unknown[]) => mockSecure.setItemAsync(...(args as [])), deleteItemAsync: async () => undefined }));
const mockKv = { setItemSync: jest.fn() };
jest.mock('expo-sqlite/kv-store', () => ({ getItemSync: () => null, setItemSync: (...args: unknown[]) => mockKv.setItemSync(...args), removeItemSync: () => undefined, getAllKeysSync: () => [] }));
const mockRouter = { back: jest.fn(), replace: jest.fn(), canGoBack: jest.fn(() => true) };
jest.mock('expo-router', () => ({ useFocusEffect: require('./fixtures/focus').useFocusEffect, useRouter: () => mockRouter, Stack: { Screen: () => null } }));
const mockClaim = jest.fn(async (_: string) => true);
const mockHolders: { end: () => Promise<void> }[] = [];
jest.mock('../src/features/call/exclusive', () => ({
  claimLive: (kind: string) => mockClaim(kind),
  holdLive: (_: string, holder: { end: () => Promise<void> }) => {
    mockHolders.push(holder);
    return () => undefined;
  },
}));
jest.mock('../src/features/call/permissions', () => ({ ensureBluetooth: () => Promise.resolve(true) }));

require('../src/i18n');
const { stashGuestLink } = require('../src/features/kaispace/links') as typeof import('../src/features/kaispace/links');
const { GuestScreen, clearDeadlineMs } = require('../src/features/kaispace/GuestScreen') as typeof import('../src/features/kaispace/GuestScreen');
const { guestRefused, guestRoomUrl, guestSignInScript, guestSignOutScript, joinAsGuest } = require('../src/features/kaispace/guest') as typeof import('../src/features/kaispace/guest');

const metrics = { frame: { x: 0, y: 0, width: 360, height: 800 }, insets: { top: 24, left: 0, right: 0, bottom: 16 } };
const invite = 'AbCdEfGhIjKlMnOpQrStUvWxYz012345';
const joined = { token: 'guest.jwt.token', roomSlug: 'kaitech-hq', roomName: 'Kaitech HQ', name: 'Budi' };

type Call = { url: string; init: RequestInit };
let calls: Call[] = [];
let answers: { status: number; body: unknown }[] = [];

function reply(status: number, body: unknown) {
  answers.push({ status, body });
}

let backPress: (() => boolean | null | undefined) | null = null;

beforeEach(() => {
  calls = [];
  answers = [];
  mockInject.mockClear();
  mockRouter.back.mockClear();
  mockRouter.replace.mockClear();
  mockClaim.mockClear();
  mockSecure.setItemAsync.mockClear();
  mockKv.setItemSync.mockClear();
  mockHolders.length = 0;
  mockWeb.props = null;
  backPress = null;
  global.fetch = jest.fn(async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    const answer = answers.shift() ?? { status: 204, body: null };
    return { status: answer.status, text: async () => (answer.body === null ? '' : JSON.stringify(answer.body)) } as Response;
  }) as unknown as typeof fetch;
  jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_, handler) => {
    backPress = () => handler({} as never);
    return { remove: () => undefined };
  });
});

async function open(link: string | null = `https://kaispace.io/@kaitech?guest=${invite}&zone=zone-7`) {
  if (link) stashGuestLink(link);
  await render(
    <SafeAreaProvider initialMetrics={metrics}>
      <GuestScreen />
    </SafeAreaProvider>,
  );
  await act(async () => undefined);
}

async function joinAs(name: string, password: string) {
  await act(async () => fireEvent.changeText(screen.getByTestId('kaispace-guest-name'), name));
  await act(async () => fireEvent.changeText(screen.getByTestId('kaispace-guest-password'), password));
  await act(async () => fireEvent.press(screen.getByTestId('kaispace-guest-join')));
  await act(async () => undefined);
}

async function say(message: object) {
  await act(async () => mockWeb.props!.onMessage({ nativeEvent: { data: JSON.stringify({ source: 'kaispace-embed', ...message }) } }));
  await act(async () => undefined);
}

function runScript(script: string, storage: Map<string, string>) {
  const posted: string[] = [];
  const localStorage = { setItem: (k: string, v: string) => storage.set(k, v), removeItem: (k: string) => storage.delete(k) };
  new Function('localStorage', 'window', script)(localStorage, { ReactNativeWebView: { postMessage: (data: string) => posted.push(data) } });
  return posted;
}

describe('KaiSpace guest link', () => {
  test('a guest joins with a name and the invite password and enters the room in the web client', async () => {
    await open();
    reply(200, joined);
    await joinAs('  Budi ', 'Pw-123');
    expect(mockClaim).toHaveBeenCalledWith('room');
    expect(calls[0].url).toBe('https://kaispace.io/api/guest/join');
    expect(JSON.parse(String(calls[0].init.body))).toEqual({ token: invite, name: 'Budi', password: 'Pw-123' });
    expect(mockWeb.props!.source.uri).toBe('https://kaispace.io/login?embed=mobile&zone=zone-7');
    expect(mockWeb.props!.injectedJavaScriptBeforeContentLoaded).toBe(guestSignInScript({ baseUrl: 'https://kaispace.io', zone: 'zone-7', ...joined }));
    expect(screen.getByTestId('kaispace-guest-web')).toBeTruthy();
  });

  test('the guest token is never written to app storage', async () => {
    await open();
    reply(200, joined);
    await joinAs('Budi', 'Pw-123');
    expect(mockSecure.setItemAsync).not.toHaveBeenCalled();
    expect(mockKv.setItemSync).not.toHaveBeenCalled();
  });

  test('a wrong password keeps the form with a clear message and no room', async () => {
    await open();
    reply(401, { error: 'Wrong password' });
    await joinAs('Budi', 'nope');
    expect(screen.getByTestId('kaispace-guest-error')).toHaveTextContent('That password is not right. Check it with the person who shared the link.');
    expect(mockWeb.props).toBeNull();
  });

  test('a name and a password are asked for before anything is sent', async () => {
    await open();
    await joinAs(' ', 'x');
    expect(screen.getByTestId('kaispace-guest-name-error')).toBeTruthy();
    await joinAs('Budi', '');
    expect(screen.getByTestId('kaispace-guest-password-error')).toBeTruthy();
    expect(calls).toHaveLength(0);
  });

  test('a screen opened without a valid KaiSpace link offers only to close', async () => {
    await open(null);
    expect(screen.getByTestId('kaispace-guest-invalid-empty')).toBeTruthy();
    expect(screen.queryByTestId('kaispace-guest-join')).toBeNull();
    await act(async () => fireEvent.press(screen.getByTestId('kaispace-guest-close')));
    expect(mockRouter.back).toHaveBeenCalledTimes(1);
  });

  test('leaving clears the guest session from the page and the upload cookie before the screen closes', async () => {
    await open();
    reply(200, joined);
    await joinAs('Budi', 'Pw-123');
    await say({ type: 'left' });
    expect(mockInject).toHaveBeenCalledWith(guestSignOutScript);
    expect(calls[1].url).toBe('https://kaispace.io/api/auth/logout');
    expect(calls[1].init.credentials).toBe('include');
    expect(mockRouter.back).not.toHaveBeenCalled();
    await say({ type: 'left' });
    expect(mockRouter.back).toHaveBeenCalledTimes(1);
  });

  test('an admin removing the guest ends the visit with the message the page gave', async () => {
    await open();
    reply(200, joined);
    await joinAs('Budi', 'Pw-123');
    await say({ type: 'removed', reason: 'kicked', message: 'Your guest link was revoked.' });
    expect(mockInject).toHaveBeenCalledWith(guestSignOutScript);
    await say({ type: 'left' });
    expect(screen.getByTestId('kaispace-guest-ended')).toHaveTextContent(/Your guest link was revoked\./);
    expect(screen.queryByTestId('kaispace-guest-web')).toBeNull();
  });

  test('a page that never confirms the sign-out still ends the visit', async () => {
    jest.useFakeTimers();
    try {
      await open();
      reply(200, joined);
      await joinAs('Budi', 'Pw-123');
      await say({ type: 'session_ended', reason: 'expired' });
      expect(screen.getByTestId('kaispace-guest-web')).toBeTruthy();
      await act(async () => jest.advanceTimersByTime(clearDeadlineMs));
      expect(screen.getByTestId('kaispace-guest-expired-empty')).toBeTruthy();
    } finally {
      jest.useRealTimers();
    }
  });

  test('a call taking the microphone ends the guest room', async () => {
    await open();
    reply(200, joined);
    await joinAs('Budi', 'Pw-123');
    await act(async () => mockHolders[0].end());
    await say({ type: 'left' });
    expect(screen.getByTestId('kaispace-guest-switched-empty')).toBeTruthy();
  });

  test('Android back is handed to the page while the room is open', async () => {
    await open();
    reply(200, joined);
    await joinAs('Budi', 'Pw-123');
    expect(backPress!()).toBe(true);
    expect(mockInject).toHaveBeenCalledWith(expect.stringContaining('kaispaceEmbed.back()'));
  });
});

describe('guest session in the page', () => {
  test('signing in removes an account token and writes only the guest keys', () => {
    const storage = new Map([['vm_token', 'account']]);
    runScript(guestSignInScript({ baseUrl: 'https://kaispace.io', zone: null, token: "t'1", roomSlug: 'r', roomName: 'Room "A"', name: 'Budi' }), storage);
    expect(Object.fromEntries(storage)).toEqual({ vm_guest_token: "t'1", vm_guest_room_slug: 'r', vm_guest_room_name: 'Room "A"', vm_guest_name: 'Budi' });
  });

  test('signing out removes every guest key and tells the app it is done', () => {
    const storage = new Map([['vm_guest_token', 't'], ['vm_guest_room_slug', 'r'], ['vm_guest_room_name', 'n'], ['vm_guest_name', 'b'], ['other', 'x']]);
    const posted = runScript(guestSignOutScript, storage);
    expect(Object.fromEntries(storage)).toEqual({ other: 'x' });
    expect(posted.map((data) => JSON.parse(data))).toEqual([{ source: 'kaispace-embed', type: 'left' }]);
  });

  test('the room address carries the zone only when the link had one', () => {
    expect(guestRoomUrl({ baseUrl: 'https://kaispace.io', zone: null })).toBe('https://kaispace.io/login?embed=mobile');
    expect(guestRoomUrl({ baseUrl: 'https://kaispace.io', zone: 'a:b' })).toBe('https://kaispace.io/login?embed=mobile&zone=a%3Ab');
  });

  test.each([
    [400, 'guest_input'],
    [401, 'guest_password'],
    [404, 'guest_link_invalid'],
    [410, 'guest_link_expired'],
    [429, 'rate_limited'],
    [502, 'server'],
  ])('a %i join answer reads as %s', (status, code) => {
    expect(guestRefused(status).code).toBe(code);
  });

  test('a join answer without a usable room is refused', async () => {
    reply(200, { token: 'x', roomSlug: '../x', roomName: 'n', name: 'b' });
    await expect(joinAsGuest({ baseUrl: 'https://kaispace.io', token: invite, zone: null }, 'Budi', 'p')).rejects.toMatchObject({ code: 'server' });
  });
});
