import { BackHandler } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { AdminScreen } from '../src/features/mom/AdminScreens';
import '../src/i18n';

const mockBack = jest.fn();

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
jest.mock('react-native-keyboard-controller', () => ({ useKeyboardState: (pick: (state: { isVisible: boolean; height: number }) => unknown) => pick({ isVisible: false, height: 0 }) }));
jest.mock('expo-router', () => ({ useRouter: () => ({ back: mockBack, replace: jest.fn(), canGoBack: () => true }), useFocusEffect: require('./fixtures/focus').useFocusEffect }));
const { screenFocus } = require('./fixtures/focus') as typeof import('./fixtures/focus');
jest.mock('../src/auth/session', () => ({ useSession: () => ({ active: null }), onAccountForgotten: jest.fn(), getSession: () => ({ accounts: [], activeId: null }) }));
jest.mock('../src/features/mom/recorder', () => ({ clock: () => '', useRecorderClock: () => 0 }));
jest.mock('../src/features/mom/uploads', () => ({ discard: jest.fn(), dismiss: jest.fn(), retry: jest.fn() }));
jest.mock('../src/features/mom/playback', () => ({ usePlayback: () => ({}), PlayerBar: () => null }));
jest.mock('../src/features/mom/McpKeysScreen', () => ({ McpKeysScreen: () => null }));
jest.mock('../src/api/resource', () => ({
  invalidate: jest.fn(),
  useResource: (key: string) => ({
    data: key === 'mom.admin.import'
      ? { projects: [], programmes: [], runs: [{ id: 4, name: 'Import 4', stateLabel: 'Done', verdictLabel: 'Clean', created: 1, updated: 0, failed: 0, conflicts: 0, startedAt: '' }] }
      : { name: 'Import 4', stateLabel: 'Done', verdictLabel: 'Clean', startedBy: '', startedAt: '', rolledBackAt: '', problems: [], warnings: [], canRollBack: false, rollbackRefusal: '', rollbackNote: '', events: [], eventTotal: 0 },
    error: null,
    refresh: jest.fn(),
  }),
}));

let backHandlers: (() => boolean)[];

beforeEach(() => {
  screenFocus.focused = true;
  mockBack.mockClear();
  backHandlers = [];
  jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_event, handler) => {
    backHandlers.push(handler as () => boolean);
    return { remove: () => (backHandlers = backHandlers.filter((item) => item !== handler)) };
  });
});

afterEach(() => jest.restoreAllMocks());

async function openRun() {
  await render(<AdminScreen part="import" />);
  await fireEvent.press(screen.getByTestId('import-run-4'));
  expect(screen.getByTestId('import-run-back')).toBeTruthy();
}

describe('MoM import admin back', () => {
  it('closes the run panel on Android back and keeps the admin page', async () => {
    await openRun();
    let handled = false;
    await act(async () => {
      handled = backHandlers.at(-1)!();
    });
    expect(handled).toBe(true);
    expect(screen.queryByTestId('import-run-back')).toBeNull();
    expect(screen.getByTestId('import-run-4')).toBeTruthy();
    expect(backHandlers).toHaveLength(0);
  });

  it('leaves Android back to a screen pushed over the run panel', async () => {
    const view = await render(<AdminScreen part="import" />);
    await fireEvent.press(screen.getByTestId('import-run-4'));
    expect(backHandlers).toHaveLength(1);
    screenFocus.focused = false;
    await view.rerender(<AdminScreen part="import" />);
    expect(backHandlers).toHaveLength(0);
    expect(screen.getByTestId('import-run-back')).toBeTruthy();
  });

  it('closes the run panel from the header back button before leaving the page', async () => {
    await openRun();
    await fireEvent.press(screen.getByTestId('header-back'));
    expect(screen.getByTestId('import-run-4')).toBeTruthy();
    expect(mockBack).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByTestId('header-back'));
    expect(mockBack).toHaveBeenCalledTimes(1);
  });
});
