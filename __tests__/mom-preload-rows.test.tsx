import { act, render, screen } from '@testing-library/react-native';
import type { Board } from '../src/features/mom/api';

require('../src/i18n');

let mockFocused = false;
let account = { id: 'u2_rows', origin: 'https://odoo.test', db: 'lab0', userId: 2, partnerId: 3, deviceId: 4, name: 'T', login: 't', signedInAt: 0 };
const mockBoard = jest.fn<Promise<Board>, []>();

jest.mock('../src/theme/reduceMotion', () => ({ useReduceMotion: () => true }));
jest.mock('expo-network', () => require('./fixtures/network').expoNetwork);
jest.mock('expo-sqlite/kv-store', () => ({ __esModule: true, default: { getItemSync: () => null, setItemSync: () => undefined, removeItemSync: () => undefined } }));
jest.mock('expo-router', () => {
  const { useEffect } = require('react');
  return { useRouter: () => ({ push: jest.fn() }), useFocusEffect: (effect: () => void) => useEffect(() => (mockFocused ? effect() : undefined), [effect, mockFocused]) };
});
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
jest.mock('react-native-worklets', () => ({ scheduleOnRN: (fn: (...args: unknown[]) => void, ...args: unknown[]) => fn(...args) }));
jest.mock('react-native-reanimated', () => {
  const { View } = require('react-native');
  const chain = (): unknown => new Proxy(() => undefined, { get: () => chain(), apply: () => chain() });
  return {
    __esModule: true,
    default: { View },
    Easing: chain(),
    useReducedMotion: () => true,
    useSharedValue: (value: unknown) => ({ get: () => value, set: () => undefined }),
    useAnimatedStyle: (style: () => object) => style(),
    withTiming: (value: unknown) => value,
  };
});
jest.mock('../src/auth/session', () => ({ useSession: () => ({ active: mockAccount() }), onAccountForgotten: () => () => undefined }));
jest.mock('../src/features/mom/api', () => ({ board: () => mockBoard(), boardPageSize: 40 }));
jest.mock('../src/features/discovery/Home', () => ({ useCurrentProgramme: () => ({ current: null }) }));
jest.mock('../src/features/mom/recorder', () => ({ useRecording: () => null, clock: () => '', useRecorderClock: () => 0 }));
jest.mock('../src/features/mom/uploads', () => ({ useUploads: () => [], discard: jest.fn(), dismiss: jest.fn(), retry: jest.fn() }));
jest.mock('../src/features/mom/StatusRow', () => ({ StatusRow: () => null }));
jest.mock('../src/features/mom/MeetingView', () => ({ MeetingView: () => null }));
jest.mock('../src/features/mom/RecorderScreen', () => ({ RecorderBar: () => null }));
jest.mock('../src/features/mom/RemoveRecording', () => ({ RemoveRecording: () => null }));
jest.mock('../src/screens/HeaderActions', () => ({ HeaderActions: () => null }));
jest.mock('react-native/Libraries/Components/RefreshControl/RefreshControl', () => {
  const { View } = jest.requireActual('react-native');
  const Control = (props: object) => <View {...props} />;
  return { __esModule: true, default: Control };
});
jest.mock('../src/ui/RowActions', () => ({ RowActions: ({ children }: { children: (bind: object) => unknown }) => children({}) }));

function mockAccount() {
  return account;
}



const meetings = Array.from({ length: 40 }, (_, index) => ({ id: index + 1, name: `Meeting ${index + 1}`, day: '2026-11-20', programme: { id: 1, name: 'P' }, recordings: 1, transcribed: 1, chip: 'done', chipLabel: 'Done', generatedAt: false as const }));

beforeEach(() => {
  jest.useFakeTimers();
  mockFocused = false;
  mockBoard.mockReset();
  mockBoard.mockResolvedValue({ programmes: [], meetings, total: 40 });
  (global as { requestIdleCallback?: unknown }).requestIdleCallback = (callback: () => void) => setTimeout(callback, 1);
  (global as { cancelIdleCallback?: unknown }).cancelIdleCallback = (id: ReturnType<typeof setTimeout>) => clearTimeout(id);
});

afterEach(() => {
  jest.useRealTimers();
});

async function idle(moments: number) {
  for (let moment = 0; moment < moments; moment += 1) {
    await act(async () => {
      jest.advanceTimersByTime(5);
    });
  }
}

const rows = () => screen.queryAllByText(/^Meeting \d+$/, { includeHiddenElements: true }).length;

it('a MoM tab prepared in the background keeps its first rows only, and adds the rest after it is first shown', async () => {
  const { MomHome } = require('../src/features/mom/MomHome') as typeof import('../src/features/mom/MomHome');
  const view = await render(<MomHome />);
  await idle(10);
  expect(rows()).toBe(10);
  mockFocused = true;
  await view.rerender(<MomHome />);
  expect(rows()).toBe(10);
  await idle(10);
  expect(rows()).toBe(40);
});
