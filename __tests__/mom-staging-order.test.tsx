import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { measureRendered } from './fixtures/measure';
import { colorsFor } from '../src/theme/tokens';
import type { Board } from '../src/features/mom/api';

require('../src/i18n');

let mockFocused = false;
let account = { id: 'u2_order', origin: 'https://odoo.test', db: 'lab0', userId: 2, partnerId: 3, deviceId: 4, name: 'T', login: 't', signedInAt: 0 };
const mockBoard = jest.fn<Promise<Board>, unknown[]>();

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
  return { __esModule: true, default: { View }, Easing: chain(), useReducedMotion: () => true, useSharedValue: (value: unknown) => ({ get: () => value, set: () => undefined, value }), useAnimatedStyle: (style: () => object) => style(), withTiming: (value: unknown) => value };
});
jest.mock('../src/auth/session', () => ({ useSession: () => ({ active: mockAccount() }), onAccountForgotten: () => () => undefined }));
jest.mock('../src/features/mom/api', () => ({ board: (...args: unknown[]) => mockBoard(...args), boardPageSize: 40 }));
jest.mock('../src/features/mom/recorder', () => ({ useRecording: () => null, clock: () => '', useRecorderClock: () => 0 }));
jest.mock('../src/features/mom/uploads', () => ({ useUploads: () => [], discard: jest.fn(), dismiss: jest.fn(), retry: jest.fn() }));
jest.mock('../src/features/mom/StatusRow', () => ({ StatusRow: () => null }));
jest.mock('../src/features/mom/MeetingView', () => ({ MeetingView: () => null }));
jest.mock('../src/features/mom/RecorderScreen', () => ({ RecorderBar: () => null }));
jest.mock('../src/features/mom/RemoveRecording', () => ({ RemoveRecording: () => null }));
jest.mock('react-native/Libraries/Components/RefreshControl/RefreshControl', () => {
  const { View } = jest.requireActual('react-native');
  const Control = (props: object) => <View {...props} />;
  return { __esModule: true, default: Control };
});
jest.mock('../src/ui/RowActions', () => ({ RowActions: ({ children }: { children: (bind: object) => unknown }) => children({}) }));

function mockAccount() {
  return account;
}

const OFFICIAL_UNTIL = 30;
const FAILED_ID = 38;
const meetingsInServerOrder = Array.from({ length: 40 }, (_, index) => {
  const id = index + 1;
  const failed = id === FAILED_ID;
  const official = !failed && id <= OFFICIAL_UNTIL;
  return {
    id,
    name: `Meeting ${id}`,
    day: '2026-11-20',
    programme: { id: 1, name: 'P' },
    recordings: 1,
    transcribed: 1,
    chip: failed ? 'failed' : 'done',
    chipLabel: failed ? 'Failed' : 'Done',
    generatedAt: false as const,
    ...(official ? { final: { documentId: id, meetingId: id, state: 'final', status: 'Final' } } : {}),
  };
});

beforeEach(() => {
  jest.useFakeTimers();
  mockFocused = false;
  mockBoard.mockReset();
  mockBoard.mockResolvedValue({ programmes: [{ id: 1, name: 'P' }], meetings: meetingsInServerOrder, total: 40 });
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

const shown = () => screen.queryAllByText(/^Meeting \d+$/, { includeHiddenElements: true }).map((node) => node.props.children);

it('staged rows keep the drawn order, so a batch never inserts above a row already on screen', async () => {
  const { MomHome } = require('../src/features/mom/MomHome') as typeof import('../src/features/mom/MomHome');
  const view = await render(<MomHome />);
  await idle(10);
  const first = shown();
  expect(first.length).toBeGreaterThan(0);
  mockFocused = true;
  await view.rerender(<MomHome />);
  await idle(60);
  const last = shown();
  expect(last.length).toBe(40);
  expect(last.slice(0, first.length)).toEqual(first);
  expect(last.indexOf('Meeting 38')).toBeLessThan(last.indexOf('Meeting 31'));
});

it('asks the board for one programme when a programme is picked', async () => {
  account = { ...account, id: 'u2_pick' };
  const { MomHome } = require('../src/features/mom/MomHome') as typeof import('../src/features/mom/MomHome');
  await render(<MomHome />);
  await idle(10);
  expect(mockBoard.mock.calls.at(-1)?.[2]).toBe(0);
  await act(async () => fireEvent(screen.getByTestId('mom-programme'), 'press'));
  await act(async () => fireEvent.press(screen.getByTestId('mom-programme-sheet-1')));
  expect(mockBoard.mock.calls.at(-1)?.[2]).toBe(1);
});

it('draws the MoM · Daftar frame: counted segments, a 32 dp programme chip on the spine, 71 dp rows and a 1 dp rule from 64 dp', async () => {
  account = { ...account, id: 'u2_frame' };
  mockFocused = true;
  const { MomHome } = require('../src/features/mom/MomHome') as typeof import('../src/features/mom/MomHome');
  const view = await render(<MomHome />);
  await idle(60);
  expect(screen.getByText('Draft 10', { includeHiddenElements: true })).toBeTruthy();
  expect(screen.getByText('Official 30', { includeHiddenElements: true })).toBeTruthy();
  const chip = StyleSheet.flatten(screen.getByTestId('mom-programme').props.style);
  expect([chip.minHeight, chip.height, chip.backgroundColor]).toEqual([32, undefined, colorsFor('light').spineChip]);
  const slop = screen.getByTestId('mom-programme').props.hitSlop;
  expect(chip.minHeight + slop.top + slop.bottom).toBeGreaterThanOrEqual(48);
  const box = measureRendered(view.toJSON(), 412);
  expect(box['meeting-1'].height).toBe(71);
  const rules = within(screen.getByTestId('mom-group-final')).getAllByTestId('mom-divider', { includeHiddenElements: true });
  expect(rules).toHaveLength(29);
  expect(StyleSheet.flatten(rules[0].props.style)).toMatchObject({ height: 1, marginLeft: 64 });
});
