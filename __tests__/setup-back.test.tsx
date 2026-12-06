import { BackHandler } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import Setup from '../src/app/setup';
import '../src/i18n';

const mockOnboarded = jest.fn();
const mockPush = jest.fn();
let mockLock: { resolve: (done: boolean) => void } | null = null;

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
jest.mock('react-native-worklets', () => ({ scheduleOnRN: (fn: (...args: unknown[]) => void, ...args: unknown[]) => fn(...args) }));
jest.mock('expo-sqlite/kv-store', () => ({ getItemSync: () => null, setItemSync: jest.fn(), removeItemSync: jest.fn() }));
jest.mock('react-native-safe-area-context', () => {
  const { View } = jest.requireActual('react-native');
  return { SafeAreaView: View, useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) };
});
jest.mock('react-native-keyboard-controller', () => {
  const { ScrollView, View } = jest.requireActual('react-native');
  return { KeyboardAwareScrollView: ScrollView, KeyboardAvoidingView: View, KeyboardStickyView: View, useKeyboardState: (pick: (state: { isVisible: boolean; height: number }) => unknown) => pick({ isVisible: false, height: 0 }) };
});
jest.mock('../src/auth/session', () => ({ markOnboarded: () => mockOnboarded() }));
jest.mock('expo-router', () => ({ useFocusEffect: require('./fixtures/focus').useFocusEffect, useRouter: () => ({ push: mockPush }) }));
const { screenFocus } = require('./fixtures/focus') as typeof import('./fixtures/focus');
jest.mock('../src/lock/lock', () => ({
  useLock: () => ({ enabled: false }),
  setLockEnabled: () => new Promise<boolean>((resolve) => (mockLock = { resolve })),
}));
jest.mock('../src/lock/useLockLabel', () => ({ useLockLabel: () => ({ method: 'fingerprint', label: 'Fingerprint', ready: true }) }));
jest.mock('../src/screens/LanguageChoices', () => ({ LanguageChoices: () => null }));

let backHandlers: (() => boolean)[];

beforeEach(() => {
  screenFocus.focused = true;
  mockOnboarded.mockClear();
  mockPush.mockClear();
  mockLock = null;
  backHandlers = [];
  jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_event, handler) => {
    backHandlers.push(handler as () => boolean);
    return { remove: () => (backHandlers = backHandlers.filter((item) => item !== handler)) };
  });
});

afterEach(() => jest.restoreAllMocks());

const pressBack = async () => {
  let handled = false;
  await act(async () => {
    handled = backHandlers.at(-1)?.() ?? false;
  });
  return handled;
};

describe('setup back', () => {
  it('returns from the lock step to the language step', async () => {
    await render(<Setup />);
    expect(backHandlers).toHaveLength(0);
    await fireEvent.press(screen.getByTestId('setup-next'));
    expect(screen.getByTestId('setup-lock-enable')).toBeTruthy();
    expect(await pressBack()).toBe(true);
    expect(screen.queryByTestId('setup-lock-enable')).toBeNull();
    expect(screen.getByTestId('setup-next')).toBeTruthy();
    expect(backHandlers).toHaveLength(0);
    expect(mockOnboarded).not.toHaveBeenCalled();
  });

  it('leaves Android back to the permissions screen pushed over the lock step', async () => {
    const view = await render(<Setup />);
    await fireEvent.press(screen.getByTestId('setup-next'));
    expect(backHandlers).toHaveLength(1);
    screenFocus.focused = false;
    await view.rerender(<Setup />);
    expect(backHandlers).toHaveLength(0);
    expect(screen.getByTestId('setup-lock-enable')).toBeTruthy();
  });

  it('holds the lock step while the lock prompt is open', async () => {
    await render(<Setup />);
    await fireEvent.press(screen.getByTestId('setup-next'));
    await fireEvent.press(screen.getByTestId('setup-lock-enable'));
    expect(await pressBack()).toBe(true);
    expect(screen.getByTestId('setup-lock-enable')).toBeTruthy();
    await act(async () => mockLock!.resolve(false));
  });

  it('ends on the permissions screen instead of finishing onboarding', async () => {
    await render(<Setup />);
    await fireEvent.press(screen.getByTestId('setup-next'));
    await fireEvent.press(screen.getByTestId('setup-lock-later'));
    expect(mockPush).toHaveBeenCalledWith('/permissions');
    expect(mockOnboarded).not.toHaveBeenCalled();
  });
});
