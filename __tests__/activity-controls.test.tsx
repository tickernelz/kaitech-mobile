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
const { ActivityScreen } = require('../src/features/activity/ActivityScreen') as typeof import('../src/features/activity/ActivityScreen');

const frame = { x: 0, y: 0, width: 360, height: 800 };
const insets = { top: 24, right: 0, bottom: 24, left: 0 };

function show() {
  return render(
    <SafeAreaProvider initialMetrics={{ frame, insets }}>
      <ActivityScreen />
    </SafeAreaProvider>,
  );
}

function selected(testID: string): boolean {
  return Boolean(screen.getByTestId(testID).props.accessibilityState?.selected);
}

function oneSelectedPerTablist() {
  const row = screen.getByTestId(screen.queryByTestId('activities-filter') ? 'activities-filter' : 'activity-filter');
  expect(row.props.accessibilityRole).toBeUndefined();
  const lists = within(row).getAllByTestId(/^activit(y|ies)-(sources|filters)$/);
  expect(lists).toHaveLength(2);
  for (const list of lists) {
    expect(list.props.accessibilityRole).toBe('tablist');
    expect(within(list).getAllByRole('tab', { selected: true })).toHaveLength(1);
  }
}

beforeEach(() => {
  mockWindow.short = false;
});

test('one chip row holds the source and its filters as two tab lists, and every former source and filter pair can be chosen', async () => {
  await show();
  const mine = screen.getByTestId('activities-filter');
  for (const id of ['activity-source-odoo', 'activity-source-discovery', 'activities-filter-all', 'activities-filter-overdue', 'activities-filter-today', 'activities-filter-planned']) {
    expect(within(mine).getByTestId(id)).toBeTruthy();
  }
  expect(screen.queryByTestId('activity-source')).toBeNull();
  for (const key of ['overdue', 'today', 'planned', 'all']) {
    await fireEvent.press(screen.getByTestId(`activities-filter-${key}`));
    expect(selected('activity-source-odoo')).toBe(true);
    expect(selected(`activities-filter-${key}`)).toBe(true);
    oneSelectedPerTablist();
  }

  await fireEvent.press(screen.getByTestId('activity-source-discovery'));
  const discovery = screen.getByTestId('activity-filter');
  for (const id of ['activity-source-odoo', 'activity-source-discovery', 'activity-filter-waiting', 'activity-filter-all']) {
    expect(within(discovery).getByTestId(id)).toBeTruthy();
  }
  expect(selected('activity-filter-waiting')).toBe(true);
  await fireEvent.press(screen.getByTestId('activity-filter-all'));
  expect(selected('activity-source-discovery')).toBe(true);
  expect(selected('activity-filter-all')).toBe(true);
  oneSelectedPerTablist();
  await fireEvent.press(screen.getByTestId('activity-filter-waiting'));
  expect(selected('activity-filter-waiting')).toBe(true);
  oneSelectedPerTablist();
});

test('Add a to-do floats as the glass button on Mine only', async () => {
  await show();
  expect(screen.getByTestId('activities-add-todo-glass')).toBeTruthy();
  expect(screen.getByTestId('activities-add-todo').props.accessibilityLabel).toBeTruthy();
  await fireEvent.press(screen.getByTestId('activity-source-discovery'));
  expect(screen.queryByTestId('activities-add-todo')).toBeNull();
});

test('on a short window Add a to-do moves into the app bar, as New chat does', async () => {
  mockWindow.short = true;
  await show();
  expect(within(screen.getByTestId('app-bar')).getByTestId('activities-add-todo')).toBeTruthy();
  expect(screen.queryByTestId('activities-add-todo-glass')).toBeNull();
});
