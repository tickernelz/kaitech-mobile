import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Linking, StyleSheet } from 'react-native';

const mockRouter = { push: jest.fn(), back: jest.fn(), dismissTo: jest.fn(), replace: jest.fn(), canGoBack: () => true };
const mockOnboarded = jest.fn();
const mockRefreshPush = jest.fn();
const mockPermission: Record<string, { granted: boolean; canAskAgain: boolean }> = {};
const mockRequested: string[] = [];

jest.mock('react-native-reanimated', () => {
  const { View } = jest.requireActual('react-native');
  const chain = (): unknown => new Proxy(() => undefined, { get: () => chain(), apply: () => chain() });
  const known = {
    __esModule: true,
    default: { View, createAnimatedComponent: (component: unknown) => component },
    useReducedMotion: () => true,
    useSharedValue: (value: unknown) => ({ get: () => value, set: () => undefined }),
    useAnimatedStyle: (style: () => object) => style(),
    withTiming: (value: unknown) => value,
    withSpring: (value: unknown) => value,
  };
  return new Proxy(known, { get: (target, key) => (key in target ? target[key as keyof typeof target] : chain()) });
});
jest.mock('../src/ui/icons', () => {
  const { View } = jest.requireActual('react-native');
  return {
    ...jest.requireActual('../src/ui/icons'),
    Icon: ({ name, color }: { name: string; color: string }) => <View testID={`icon-${name}`} color={color} />,
  };
});
jest.mock('react-native-worklets', () => ({ scheduleOnRN: (fn: (...args: unknown[]) => void, ...args: unknown[]) => fn(...args) }));
jest.mock('react-native-safe-area-context', () => {
  const { View } = jest.requireActual('react-native');
  return { SafeAreaView: View, SafeAreaProvider: View, useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) };
});
jest.mock('expo-router', () => ({ useRouter: () => mockRouter, Redirect: () => null }));
jest.mock('expo-sqlite/kv-store', () => ({ getItemSync: () => null, setItemSync: () => undefined, removeItemSync: () => undefined }));
jest.mock('expo-secure-store', () => ({
  WHEN_UNLOCKED_THIS_DEVICE_ONLY: 0,
  setItemAsync: async () => undefined,
  getItemAsync: async () => null,
  deleteItemAsync: async () => undefined,
}));
jest.mock('expo-haptics', () => ({
  selectionAsync: async () => undefined,
  impactAsync: async () => undefined,
  notificationAsync: async () => undefined,
  performAndroidHapticsAsync: async () => undefined,
  ImpactFeedbackStyle: {},
  NotificationFeedbackType: {},
  AndroidHaptics: {},
}));
jest.mock('expo-web-browser', () => ({ openAuthSessionAsync: jest.fn() }));
jest.mock('expo-constants', () => ({ __esModule: true, default: { expoConfig: { extra: { linkHost: 'lab0.kaitech.io', defaultDatabase: 'lab0' } } } }));
jest.mock('../src/lock/lock', () => ({ resetLock: jest.fn() }));
jest.mock('../src/features/chat/push', () => ({ refreshPush: (id: string) => mockRefreshPush(id) }));
jest.mock('../src/auth/session', () => ({
  ...jest.requireActual('../src/auth/session'),
  markOnboarded: () => mockOnboarded(),
  getSession: () => ({ accounts: [], activeId: 'u7_x', expired: false, onboarded: false }),
}));

let mockWindow: 'compact' | 'expanded' = 'compact';
jest.mock('../src/layout/windowClass', () => ({ ...jest.requireActual('../src/layout/windowClass'), useWindowClass: () => ({ windowClass: mockWindow, width: mockWindow === 'compact' ? 360 : 1280, height: 800, landscape: mockWindow !== 'compact', short: false }) }));

function mockPermissionModule(kind: string) {
  return {
    read: async () => mockPermission[kind],
    request: async () => {
      mockRequested.push(kind);
      mockPermission[kind] = { granted: true, canAskAgain: true };
      return mockPermission[kind];
    },
  };
}

jest.mock('expo-notifications', () => {
  const access = mockPermissionModule('notifications');
  return { getPermissionsAsync: access.read, requestPermissionsAsync: access.request };
});
jest.mock('expo-audio', () => {
  const access = mockPermissionModule('microphone');
  return { getRecordingPermissionsAsync: access.read, requestRecordingPermissionsAsync: access.request };
});
jest.mock('expo-location', () => {
  const access = mockPermissionModule('location');
  return { getForegroundPermissionsAsync: access.read, requestForegroundPermissionsAsync: access.request };
});
jest.mock('expo-camera', () => {
  const access = mockPermissionModule('camera');
  return { Camera: { getCameraPermissionsAsync: access.read, requestCameraPermissionsAsync: access.request } };
});

require('../src/i18n');
const { PasswordSignIn } = require('../src/screens/PasswordSignIn') as typeof import('../src/screens/PasswordSignIn');
const { TwoFactorScreen } = require('../src/screens/TwoFactorScreen') as typeof import('../src/screens/TwoFactorScreen');
const { PermissionsIntro } = require('../src/screens/PermissionsIntro') as typeof import('../src/screens/PermissionsIntro');
const password = require('../src/auth/password') as typeof import('../src/auth/password');

const endpoint = { origin: 'https://lab0.kaitech.io', db: 'lab0' };
const device = { access_token: 'tok', device_id: 4, user_id: 7, partner_id: 9, name: 'Dewi', login: 'dewi@kaitech.example', db: 'lab0' };
const sent: { path: string; body: Record<string, unknown> }[] = [];
let replies: { status: number; body: unknown }[] = [];

beforeAll(() => {
  global.fetch = jest.fn(async (url: string, init: RequestInit) => {
    sent.push({ path: new URL(url).pathname, body: init.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : {} });
    const next = replies.shift() ?? { status: 404, body: {} };
    return { status: next.status, text: async () => JSON.stringify(next.body) } as Response;
  }) as unknown as typeof fetch;
});

beforeEach(() => {
  sent.length = 0;
  replies = [];
  mockRequested.length = 0;
  Object.values(mockRouter).forEach((value) => typeof value === 'function' && 'mockReset' in value && (value as jest.Mock).mockReset());
  mockOnboarded.mockReset();
  mockRefreshPush.mockReset();
  password.holdTwoFactor(null);
  mockWindow = 'compact';
});

async function signIn(onDone = jest.fn()) {
  await render(<PasswordSignIn endpoint={endpoint} onDone={onDone} />);
  await fireEvent.changeText(screen.getByTestId('password-sign-in-email'), 'dewi@kaitech.example');
  await fireEvent.changeText(screen.getByTestId('password-sign-in-password'), 'secret');
  await fireEvent.press(screen.getByTestId('password-sign-in-submit'));
  return onDone;
}

describe('password sign-in screen', () => {
  it('shows a wrong password on both fields and keeps the person on the screen', async () => {
    replies = [{ status: 401, body: { error: 'invalid_grant', error_code: 'credentials_invalid' } }];
    const onDone = await signIn();
    await waitFor(() => expect(screen.getByTestId('password-sign-in-error')).toHaveTextContent('Wrong email or password.'));
    expect(onDone).not.toHaveBeenCalled();
    expect(mockRouter.push).not.toHaveBeenCalled();
    await fireEvent.changeText(screen.getByTestId('password-sign-in-password'), 'secret2');
    expect(screen.queryByTestId('password-sign-in-error')).toBeNull();
  });

  it('says how long a locked email waits', async () => {
    replies = [{ status: 429, body: { error_code: 'account_locked', retry_after: 610 } }];
    await signIn();
    await waitFor(() => expect(screen.getByTestId('password-sign-in-error')).toHaveTextContent(/try again in 11 min\.$/));
  });

  it('opens the code screen when the account asks for two-factor', async () => {
    replies = [{ status: 200, body: { two_factor: { challenge: 'ch', method: 'totp', expires_in: 300, backup_codes: true } } }];
    const onDone = await signIn();
    await waitFor(() => expect(mockRouter.push).toHaveBeenCalledWith('/two-factor'));
    expect(password.currentTwoFactor()).toMatchObject({ challenge: 'ch', login: 'dewi@kaitech.example' });
    expect(onDone).not.toHaveBeenCalled();
  });

  it('finishes straight away for an account without two-factor', async () => {
    replies = [{ status: 200, body: device }];
    const onDone = await signIn();
    await waitFor(() => expect(onDone).toHaveBeenCalledTimes(1));
  });

  it('sends the reset link and says so without telling whether the email exists', async () => {
    replies = [{ status: 202, body: { sent: true } }];
    await render(<PasswordSignIn endpoint={endpoint} initialLogin="dewi@kaitech.example" onDone={jest.fn()} />);
    await fireEvent.press(screen.getByTestId('password-sign-in-forgot'));
    await fireEvent.press(screen.getByTestId('forgot-password-send'));
    await waitFor(() => expect(screen.getByTestId('forgot-password-sent')).toHaveTextContent(/^If dewi@kaitech\.example has an account/));
    expect(sent).toEqual([{ path: '/kaitech_mobile/password/forgot', body: { login: 'dewi@kaitech.example' } }]);
  });

  it('hides the QR button for an account on another server', async () => {
    await render(<PasswordSignIn endpoint={{ origin: 'https://erp.example.com', db: '' }} onDone={jest.fn()} />);
    expect(screen.queryByTestId('password-sign-in-scan')).toBeNull();
  });

  it('opens the QR scanner from the second button', async () => {
    await render(<PasswordSignIn endpoint={endpoint} onDone={jest.fn()} />);
    expect(screen.getByTestId('password-sign-in-scan')).toHaveTextContent('Scan a code from lab0');
    await fireEvent.press(screen.getByTestId('password-sign-in-scan'));
    expect(mockRouter.push).toHaveBeenCalledWith('/connect-phone');
  });
});

describe('sign-in on a tablet (figcraft Tablet · Masuk)', () => {
  test('the form sits in a centred 440 dp card on the canvas and still reaches the server', async () => {
    mockWindow = 'expanded';
    replies = [{ status: 401, body: { error: 'invalid_grant', error_code: 'credentials_invalid' } }];
    await signIn();
    const card = StyleSheet.flatten(screen.getByTestId('password-sign-in-card').props.style);
    expect(card).toMatchObject({ width: 440, padding: 32, borderRadius: 16 });
    await waitFor(() => expect(screen.getByTestId('password-sign-in-error')).toHaveTextContent('Wrong email or password.'));
  });
});

describe('two-factor screen', () => {
  const two = { ...endpoint, login: 'dewi@kaitech.example', challenge: 'ch', method: 'totp' as const, backupCodes: false, expiresAt: Date.now() + 300_000 };

  it('verifies as soon as six digits are typed, with the trust choice, and leaves the sign-in screens', async () => {
    password.holdTwoFactor(two);
    replies = [{ status: 200, body: device }];
    await render(<TwoFactorScreen />);
    expect(screen.queryByTestId('two-factor-switch')).toBeNull();
    await fireEvent.press(screen.getByTestId('two-factor-trust'));
    await fireEvent.changeText(screen.getByTestId('two-factor-code'), '12a3456');
    await waitFor(() => expect(mockRouter.dismissTo).toHaveBeenCalledWith('/'));
    expect(sent[0]).toEqual({ path: '/kaitech_mobile/login/verify', body: { challenge: 'ch', code: '123456', trust: true } });
  });

  it('clears a wrong code so it can be typed again', async () => {
    password.holdTwoFactor(two);
    replies = [{ status: 401, body: { error_code: 'code_invalid' } }];
    await render(<TwoFactorScreen />);
    await fireEvent.changeText(screen.getByTestId('two-factor-code'), '654321');
    await waitFor(() => expect(screen.getByTestId('two-factor-error')).toHaveTextContent(/^Wrong or already used code\./));
    expect(screen.getByTestId('two-factor-code').props.value).toBe('');
    expect(mockRouter.dismissTo).not.toHaveBeenCalled();
  });

  it('offers backup codes only when the server allows them', async () => {
    password.holdTwoFactor({ ...two, backupCodes: true });
    replies = [{ status: 200, body: device }];
    await render(<TwoFactorScreen />);
    await fireEvent.press(screen.getByTestId('two-factor-switch'));
    await fireEvent.changeText(screen.getByTestId('two-factor-backup'), 'abcd-efgh-jkmn');
    await fireEvent.press(screen.getByTestId('two-factor-verify'));
    await waitFor(() => expect(sent[0]?.body).toEqual({ challenge: 'ch', backup_code: 'abcd-efgh-jkmn' }));
  });
});

describe('scanner bar on Android', () => {
  it('draws the close button in the colour it is given, so it shows on the dark camera screen', async () => {
    const { IconButton } = require('../src/ui/IconButton.android') as typeof import('../src/ui/IconButton.android');
    await render(<IconButton icon="close" label="Close" color="#F3F1F6" onPress={jest.fn()} testID="close" />);
    expect(screen.getByTestId('icon-close', { includeHiddenElements: true }).props.color).toBe('#F3F1F6');
  });
});

describe('permissions intro', () => {
  beforeEach(() => {
    Object.assign(mockPermission, {
      notifications: { granted: false, canAskAgain: true },
      microphone: { granted: true, canAskAgain: true },
      location: { granted: false, canAskAgain: true },
      camera: { granted: false, canAskAgain: true },
    });
  });

  it('shows what is already allowed and asks the phone when a switch is turned on', async () => {
    await render(<PermissionsIntro />);
    await waitFor(() => expect(screen.getByTestId('permissions-microphone')).toBeChecked());
    expect(screen.getByTestId('permissions-notifications')).not.toBeChecked();
    await fireEvent.press(screen.getByTestId('permissions-notifications'));
    await waitFor(() => expect(screen.getByTestId('permissions-notifications')).toBeChecked());
    expect(mockRequested).toEqual(['notifications']);
    expect(mockRefreshPush).toHaveBeenCalledWith('u7_x');
  });

  it('sends an allowed permission to the phone settings instead of asking again', async () => {
    const settings = jest.spyOn(Linking, 'openSettings').mockResolvedValue();
    await render(<PermissionsIntro />);
    await waitFor(() => expect(screen.getByTestId('permissions-microphone')).toBeChecked());
    await fireEvent.press(screen.getByTestId('permissions-microphone'));
    expect(settings).toHaveBeenCalled();
    expect(mockRequested).toEqual([]);
  });

  it('finishes onboarding from the bottom button', async () => {
    await render(<PermissionsIntro />);
    await act(async () => fireEvent.press(screen.getByTestId('permissions-continue')));
    expect(mockOnboarded).toHaveBeenCalledTimes(1);
  });
});
