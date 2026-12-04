import { fireEvent, render, screen, within } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

jest.mock('../src/theme/reduceMotion', () => ({ useReduceMotion: () => true }));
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
    withSpring: (value: unknown) => value,
  };
});
jest.mock('expo-sqlite/kv-store', () => ({ getItemSync: () => null, setItemSync: () => undefined, removeItemSync: () => undefined }));
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn(), back: jest.fn(), navigate: jest.fn(), setParams: jest.fn() }), useLocalSearchParams: () => ({}) }));
jest.mock('expo-linking', () => ({ openURL: jest.fn() }));
jest.mock('expo-network', () => require('./fixtures/network').expoNetwork);
jest.mock('../src/auth/session', () => ({
  useSession: () => ({ active: { id: 'u1_a', name: 'Budi Santoso', partnerId: 3, origin: 'https://a.test' } }),
  accountKnown: () => true,
  onAccountForgotten: () => () => undefined,
}));
jest.mock('../src/api/resource', () => ({
  useResource: () => ({ data: { items: [], daily: { channel: null, reaches: false, on: false } }, loading: false, error: undefined, refresh: jest.fn() }),
  update: jest.fn(),
}));
jest.mock('../src/features/activity/useActivityOverview', () => ({
  useActivityOverview: () => ({ data: { activities: [], groups: [], meetings: [] }, loading: false, error: undefined, refresh: jest.fn() }),
}));
jest.mock('../src/ui/RowActions', () => ({ RowActions: () => null }));
jest.mock('../src/features/activity/ScheduleSheet', () => ({ ScheduleSheet: () => null }));
jest.mock('../src/features/discovery/api', () => ({ briefing: jest.fn(), setDailyBriefing: jest.fn() }));
const mockWindow = { short: false };
jest.mock('../src/layout/windowClass', () => ({
  ...jest.requireActual('../src/layout/windowClass'),
  useWindowClass: () => ({ windowClass: 'compact', width: 360, height: mockWindow.short ? 360 : 800, landscape: mockWindow.short, short: mockWindow.short }),
}));

require('../src/i18n');
const { TasksScreen } = require('../src/features/activity/TasksScreen') as typeof import('../src/features/activity/TasksScreen');
const { TeamHome } = require('../src/features/home/TeamHome') as typeof import('../src/features/home/TeamHome');

const frame = { x: 0, y: 0, width: 360, height: 800 };
const insets = { top: 24, right: 0, bottom: 24, left: 0 };

function show(screenElement = <TasksScreen />) {
  return render(<SafeAreaProvider initialMetrics={{ frame, insets }}>{screenElement}</SafeAreaProvider>);
}

function selected(testID: string): boolean {
  return Boolean(screen.getByTestId(testID).props.accessibilityState?.selected);
}

function oneSelected(testID: string) {
  const list = screen.getByTestId(testID);
  expect(list.props.accessibilityRole).toBe('tablist');
  expect(within(list).getAllByRole('tab', { selected: true })).toHaveLength(1);
}

beforeEach(() => {
  mockWindow.short = false;
});

test('Tugas lists my Odoo to-dos under one filter row, with no Discovery source to switch to', async () => {
  await show();
  const row = screen.getByTestId('activities-filter');
  for (const key of ['all', 'overdue', 'today', 'planned']) expect(within(row).getByTestId('activities-filter-' + key)).toBeTruthy();
  expect(screen.queryByTestId('activity-sources')).toBeNull();
  expect(screen.queryByTestId('activity-source-discovery')).toBeNull();
  for (const key of ['overdue', 'today', 'planned', 'all']) {
    await fireEvent.press(screen.getByTestId('activities-filter-' + key));
    expect(selected('activities-filter-' + key)).toBe(true);
    oneSelected('activities-filters');
  }
});

test('Beranda shows a team member what waits on them from Discovery, waiting first, and can show every item', async () => {
  await show(<TeamHome />);
  expect(screen.getByTestId('tab-home')).toBeTruthy();
  expect(screen.queryByTestId('activity-sources')).toBeNull();
  expect(selected('activity-filter-waiting')).toBe(true);
  await fireEvent.press(screen.getByTestId('activity-filter-all'));
  expect(selected('activity-filter-all')).toBe(true);
  oneSelected('activity-filters');
});

test('Add a to-do floats as the labelled button on Tugas', async () => {
  await show();
  expect(screen.getByTestId('activities-add-todo-surface')).toBeTruthy();
  expect(screen.getByTestId('activities-add-todo').props.accessibilityLabel).toBeTruthy();
});

test('on a short window Add a to-do moves into the app bar, as New chat does', async () => {
  mockWindow.short = true;
  await show();
  expect(within(screen.getByTestId('app-bar')).getByTestId('activities-add-todo')).toBeTruthy();
  expect(screen.queryByTestId('activities-add-todo-surface')).toBeNull();
});
