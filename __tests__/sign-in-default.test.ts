import { createElement, type ReactElement } from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

const mockExtra: Record<string, unknown> = {};
const mockPush = jest.fn();
const mockOpen = jest.fn();
let mockActive: { origin: string; db: string; login: string } | null = null;

jest.mock('react-native-reanimated', () => {
  const { View } = require('react-native');
  const chain = (): unknown => new Proxy(() => undefined, { get: () => chain(), apply: () => chain() });
  return {
    __esModule: true,
    default: { View },
    FadeIn: chain(),
    FadeInDown: chain(),
    Easing: chain(),
    useReducedMotion: () => true,
    useSharedValue: (value: unknown) => ({ get: () => value, set: () => undefined }),
    useAnimatedStyle: (style: () => object) => style(),
    withTiming: (value: unknown) => value,
  };
});
jest.mock('expo-sqlite/kv-store', () => ({
  getItemSync: () => null,
  setItemSync: () => undefined,
  removeItemSync: () => undefined,
}));
jest.mock('expo-constants', () => ({
  __esModule: true,
  default: {
    get expoConfig() {
      return { extra: mockExtra };
    },
  },
}));
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, back: jest.fn() }),
  useLocalSearchParams: () => ({}),
  Redirect: ({ href }: { href: string }) => {
    mockPush(`redirect:${href}`);
    return null;
  },
}));
jest.mock('expo-secure-store', () => ({
  WHEN_UNLOCKED_THIS_DEVICE_ONLY: 0,
  setItemAsync: async () => undefined,
  getItemAsync: async () => null,
  deleteItemAsync: async () => undefined,
}));
jest.mock('expo-web-browser', () => ({ openAuthSessionAsync: (...args: unknown[]) => mockOpen(...args) }));
jest.mock('../src/auth/pkce', () => ({ createPkce: async () => ({ verifier: 'v', challenge: 'c', state: 's' }) }));
jest.mock('../src/auth/session', () => ({
  addAccount: jest.fn(),
  readTrust: async () => null,
  saveTrust: async () => undefined,
  useSession: () => ({ active: mockActive }),
}));

require('../src/i18n');
const Welcome = (require('../src/app/welcome') as typeof import('../src/app/welcome')).default;
const AddAccount = (require('../src/app/add-account') as typeof import('../src/app/add-account')).default;
const ExpiredSignIn = (require('../src/app/expired-sign-in') as typeof import('../src/app/expired-sign-in')).default;
const { SignInForm } = require('../src/screens/SignInForm') as typeof import('../src/screens/SignInForm');

const frame = { x: 0, y: 0, width: 390, height: 844 };
const insets = { top: 47, bottom: 34, left: 0, right: 0 };

function renderWithInsets(element: ReactElement) {
  return render(createElement(SafeAreaProvider, { initialMetrics: { frame, insets } }, element));
}

function openedUrl(): URL {
  return new URL(mockOpen.mock.calls[0][0] as string);
}

function configure(extra: Record<string, unknown>) {
  for (const key of Object.keys(mockExtra)) delete mockExtra[key];
  Object.assign(mockExtra, extra);
}

beforeEach(() => {
  mockPush.mockReset();
  mockOpen.mockReset().mockResolvedValue({ type: 'cancel' });
});

describe('sign-in with a build default server', () => {
  beforeEach(() => configure({ linkHost: 'lab0.kaitech.io', defaultDatabase: 'lab0' }));

  it('signs in with email and password on the default server without opening the browser', async () => {
    await renderWithInsets(createElement(Welcome));
    expect(screen.getByTestId('password-sign-in-scan')).toHaveTextContent('Scan a code from lab0');
    expect(screen.queryByTestId('sign-in-server')).toBeNull();
    expect(mockOpen).not.toHaveBeenCalled();
  });

  it('keeps another server reachable from the first screen', async () => {
    await renderWithInsets(createElement(Welcome));
    await fireEvent.press(screen.getByTestId('password-sign-in-other-server'));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/sign-in', params: { custom: '1' } });
  });

  it('adds an account on another server and comes back to the password screen', async () => {
    await renderWithInsets(createElement(AddAccount));
    await fireEvent.press(screen.getByTestId('password-sign-in-other-server'));
    expect(screen.getByTestId('sign-in-server')).toBeTruthy();
    expect(screen.queryByTestId('sign-in-use-default')).toBeNull();
    await fireEvent.changeText(screen.getByTestId('sign-in-server'), 'erp.example.com');
    await fireEvent.changeText(screen.getByTestId('sign-in-database'), 'erp_main');
    await fireEvent.press(screen.getByTestId('sign-in-continue'));
    await waitFor(() => expect(mockOpen).toHaveBeenCalledTimes(1));
    expect(openedUrl().host).toBe('erp.example.com');
    await fireEvent.press(screen.getByTestId('sign-in-back'));
    expect(screen.getByTestId('password-sign-in-email')).toBeTruthy();
  });

  it('signs an expired account in through the browser when its server has no password sign-in', async () => {
    mockActive = { origin: 'https://erp.example.com', db: 'erp_main', login: 'dewi@erp.example' };
    const fetched: string[] = [];
    global.fetch = jest.fn(async (url: string) => {
      fetched.push(new URL(url).pathname);
      return { status: 404, text: async () => '' } as Response;
    }) as unknown as typeof fetch;
    await renderWithInsets(createElement(ExpiredSignIn));
    await fireEvent.changeText(screen.getByTestId('password-sign-in-password'), 'secret');
    await fireEvent.press(screen.getByTestId('password-sign-in-submit'));
    await waitFor(() => expect(mockOpen).toHaveBeenCalledTimes(1));
    expect(fetched).toEqual(['/kaitech_mobile/login']);
    expect(openedUrl().host).toBe('erp.example.com');
    expect(openedUrl().searchParams.get('db')).toBe('erp_main');
    mockActive = null;
  });

  it('checks a custom server and database before the browser opens, and leaves the way back to the caller', async () => {
    const onBack = jest.fn();
    await renderWithInsets(createElement(SignInForm, { custom: true, onDone: jest.fn(), onBack }));
    await fireEvent.changeText(screen.getByTestId('sign-in-server'), 'http://erp.example.com');
    await fireEvent.press(screen.getByTestId('sign-in-continue'));
    await waitFor(() => expect(screen.getByTestId('sign-in-server-error')).toHaveTextContent('The server must use a secure connection (https).'));
    await fireEvent.changeText(screen.getByTestId('sign-in-server'), 'erp.example.com');
    await fireEvent.changeText(screen.getByTestId('sign-in-database'), 'erp main');
    await fireEvent.press(screen.getByTestId('sign-in-continue'));
    await waitFor(() => expect(screen.getByTestId('sign-in-database-error')).toHaveTextContent("That doesn't look like a database name."));
    expect(mockOpen).not.toHaveBeenCalled();

    expect(screen.queryByTestId('sign-in-use-default')).toBeNull();
    await fireEvent.press(screen.getByTestId('sign-in-back'));
    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it('signs in to a valid custom server and database', async () => {
    await renderWithInsets(createElement(SignInForm, { custom: true, onDone: jest.fn(), onBack: jest.fn() }));
    await fireEvent.changeText(screen.getByTestId('sign-in-server'), 'erp.example.com');
    await fireEvent.changeText(screen.getByTestId('sign-in-database'), 'erp_main');
    await fireEvent.press(screen.getByTestId('sign-in-continue'));
    await waitFor(() => expect(mockOpen).toHaveBeenCalledTimes(1));
    expect(openedUrl().host).toBe('erp.example.com');
    expect(openedUrl().searchParams.get('db')).toBe('erp_main');
  });
});

describe('sign-in to a server with one database', () => {
  beforeEach(() => configure({ linkHost: 'lab0.kaitech.io', defaultDatabase: 'lab0' }));

  it('opens the custom server without a database when the field is left empty', async () => {
    await renderWithInsets(createElement(SignInForm, { custom: true, onDone: jest.fn(), onBack: jest.fn() }));
    await fireEvent.changeText(screen.getByTestId('sign-in-server'), 'erp.example.com');
    await fireEvent.press(screen.getByTestId('sign-in-continue'));
    await waitFor(() => expect(mockOpen).toHaveBeenCalledTimes(1));
    expect(openedUrl().origin + openedUrl().pathname).toBe('https://erp.example.com/kaitech_mobile/authorize');
  });
});

describe('sign-in when the build has no default database', () => {
  beforeEach(() => configure({ linkHost: 'lab0.kaitech.io' }));

  it('sends welcome to the server form', async () => {
    await renderWithInsets(createElement(Welcome));
    expect(mockPush).toHaveBeenCalledWith('redirect:/sign-in');
    expect(mockOpen).not.toHaveBeenCalled();
  });

  it('shows the server form without a way back to a default', async () => {
    await renderWithInsets(createElement(SignInForm, { onDone: jest.fn(), onBack: jest.fn() }));
    expect(screen.getByTestId('sign-in-server')).toBeTruthy();
    expect(screen.queryByTestId('sign-in-use-default')).toBeNull();
    expect(screen.queryByTestId('sign-in-other-server')).toBeNull();
  });
});
