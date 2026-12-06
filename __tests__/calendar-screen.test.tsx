import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

jest.mock('../src/theme/reduceMotion', () => ({ useReduceMotion: () => true }));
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
    withSpring: (value: unknown) => value,
  };
});
jest.mock('@shopify/flash-list', () => {
  const { createElement, Fragment } = require('react');
  return {
    FlashList: ({ ListHeaderComponent, ListEmptyComponent, ListFooterComponent, data, renderItem }: { ListHeaderComponent?: unknown; ListEmptyComponent?: unknown; ListFooterComponent?: unknown; data: unknown[]; renderItem: (row: { item: unknown; index: number }) => unknown }) =>
      createElement(Fragment, null, ListHeaderComponent, data.length ? data.map((item, index) => createElement(Fragment, { key: index }, renderItem({ item, index }))) : ListEmptyComponent, ListFooterComponent),
  };
});
jest.mock('expo-sqlite/kv-store', () => ({ getItemSync: () => null, setItemSync: () => undefined, removeItemSync: () => undefined, getAllKeysSync: () => [] }));
jest.mock('expo-network', () => require('./fixtures/network').expoNetwork);
const mockPush = jest.fn();
const mockBack = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush, navigate: jest.fn(), back: mockBack, canGoBack: () => true, replace: jest.fn() }) }));
const mockAccount = { id: 'u9_a', name: 'Dewi Lestari', partnerId: 3, userId: 9, origin: 'https://a.test', db: 'lab0' };
jest.mock('../src/auth/session', () => ({ ...jest.requireActual('../src/auth/session'), useSession: () => ({ active: mockAccount }) }));
const mockBearer = jest.fn();
const mockBearerFile = jest.fn();
jest.mock('../src/api/odoo', () => ({
  ...jest.requireActual('../src/api/odoo'),
  bearer: (...args: unknown[]) => mockBearer(...args),
  bearerFile: (...args: unknown[]) => mockBearerFile(...args),
  bearerHeaders: async () => ({ Authorization: 'Bearer t' }),
}));
const mockData: Record<string, unknown> = {};
const mockPaths: (string | null)[] = [];
const mockInvalidate = jest.fn();
const mockUpdate = jest.fn();
jest.mock('../src/api/resource', () => ({
  useResource: (path: string | null) => {
    mockPaths.push(path);
    return { data: path ? mockData[path] : undefined, loading: false, error: undefined, refresh: async () => undefined, key: path };
  },
  update: (...args: unknown[]) => mockUpdate(...args),
  invalidate: (...args: unknown[]) => mockInvalidate(...args),
}));
const mockNotice = jest.fn();
let mockWindow: 'expanded' | null = null;
jest.mock('../src/layout/windowClass', () => {
  const actual = jest.requireActual('../src/layout/windowClass');
  return { ...actual, useWindowClass: () => (mockWindow ? { windowClass: mockWindow, width: 1192, height: 772, landscape: true, short: false } : actual.useWindowClass()) };
});
jest.mock('../src/ui/undo', () => ({ ...jest.requireActual('../src/ui/undo'), showNotice: (label: string) => mockNotice(label) }));

const metrics = { frame: { x: 0, y: 0, width: 360, height: 800 }, insets: { top: 24, left: 0, right: 0, bottom: 16 } };
const framed = (element: React.ReactNode) => <SafeAreaProvider initialMetrics={metrics}>{element}</SafeAreaProvider>;

jest.mock('expo-crypto', () => ({ randomUUID: () => 'k-0000000000000002' }));
const mockRemember = jest.fn();
jest.mock('../src/features/discovery/store', () => ({ rememberProgramme: (...args: unknown[]) => mockRemember(...args) }));

require('../src/i18n');
const { ApiError } = jest.requireActual('../src/api/odoo') as typeof import('../src/api/odoo');
const api = require('../src/features/calendar/api') as typeof import('../src/features/calendar/api');
const time = require('../src/features/calendar/time') as typeof import('../src/features/calendar/time');
const { CalendarScreen } = require('../src/features/calendar/CalendarScreen') as typeof import('../src/features/calendar/CalendarScreen');
const { NewEventScreen } = require('../src/features/calendar/NewEventScreen') as typeof import('../src/features/calendar/NewEventScreen');
const { EventScreen, whenText } = require('../src/features/calendar/EventScreen') as typeof import('../src/features/calendar/EventScreen');

const rawItem = (key: string, over: Record<string, unknown> = {}) => ({
  key,
  kind: 'meeting',
  event_id: Number(key.split(':')[1]),
  task_id: null,
  title: 'Rapat Gap Sales',
  start: '2026-12-07 03:00:00',
  stop: '2026-12-07 04:00:00',
  all_day: false,
  location: 'Gudang Contoh',
  videocall_url: null,
  attendee_count: 5,
  my_answer: 'accepted',
  organizer: { id: 2, name: 'Rian Hakim' },
  meeting_id: null,
  engagement_id: null,
  can_record: false,
  project: null,
  ...over,
});

beforeAll(() => {
  jest.useFakeTimers({ now: new Date('2026-12-07T01:00:00Z'), doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
});
afterAll(() => jest.useRealTimers());

beforeEach(() => {
  for (const mock of [mockPush, mockBack, mockBearer, mockInvalidate, mockUpdate, mockNotice, mockRemember]) mock.mockReset();
  for (const key of Object.keys(mockData)) delete mockData[key];
  mockPaths.length = 0;
  mockWindow = null;
});

describe('agenda days', () => {
  it('turns a Jakarta clock into UTC and back across midnight', () => {
    expect(time.zoneToUtc('2026-12-07', '06:30', 'Asia/Jakarta')).toBe('2026-12-06 23:30:00');
    expect(time.localStamp('Asia/Jakarta', '2026-12-06 23:30:00')).toBe('2026-12-07 06:30:00');
    expect(time.zoneToUtc('2026-07-01', '10:00', 'Europe/Amsterdam')).toBe('2026-07-01 08:00:00');
  });

  it('puts a timed item on its local day and an all-day item on its own days', () => {
    const late = api.itemFrom(rawItem('event:1', { start: '2026-12-06 18:00:00', stop: '2026-12-06 19:00:00' }))!;
    const trip = api.itemFrom(rawItem('event:2', { all_day: true, start: '2026-12-08 00:00:00', stop: '2026-12-09 00:00:00' }))!;
    const days = time.itemsByDay([late, trip], 'Asia/Jakarta');
    expect(days.get('2026-12-07')?.map((item) => item.key)).toEqual(['event:1']);
    expect(days.get('2026-12-08')?.map((item) => item.key)).toEqual(['event:2']);
    expect(days.get('2026-12-09')?.map((item) => item.key)).toEqual(['event:2']);
    expect(time.weekOf('2026-12-10')).toEqual(['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13']);
  });

  it('ends a meeting at midnight on its own day', () => {
    const evening = api.itemFrom(rawItem('event:3', { start: '2026-12-07 12:00:00', stop: '2026-12-07 17:00:00' }))!;
    expect(time.daysOfItem(evening, 'Asia/Jakarta')).toEqual(['2026-12-07']);
  });

  it('drops items without a key or start', () => {
    expect(api.agendaFrom({ items: [{ title: 'x' }, rawItem('event:1')], tz: 'Asia/Jakarta' }).items).toHaveLength(1);
    expect(api.agendaFrom(null)).toEqual({ items: [], tz: 'UTC' });
  });
});

describe('Calendar screen', () => {
  const week = api.agendaPath('2026-12-07', '2026-12-13');

  it('shows the selected day, records a Discovery meeting into its programme', async () => {
    mockData[week] = api.agendaFrom({
      tz: 'Asia/Jakarta',
      items: [
        rawItem('event:1', { meeting_id: 31, engagement_id: 4, can_record: true }),
        rawItem('task:9', { kind: 'task', event_id: null, task_id: 9, title: 'Kirim ringkasan sponsor', all_day: true, start: '2026-12-07 00:00:00', stop: '2026-12-07 00:00:00', project: { id: 5, name: 'Gudang' } }),
        rawItem('event:2', { start: '2026-12-08 03:00:00', stop: '2026-12-08 04:00:00', title: 'Besok' }),
      ],
    });
    await render(framed(<CalendarScreen />));
    expect(screen.getByText('Rapat Gap Sales')).toBeTruthy();
    expect(screen.getByText('10.00')).toBeTruthy();
    expect(screen.getByText('Task deadline · Gudang')).toBeTruthy();
    expect(screen.queryByText('Besok')).toBeNull();
    await fireEvent.press(screen.getByTestId('calendar-record-event:1'));
    expect(mockRemember).toHaveBeenCalledWith('u9_a', 4);
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/mom/new', params: { meeting: '31' } });
    await fireEvent.press(screen.getByTestId('calendar-day-2026-12-08'));
    expect(screen.getByText('Besok')).toBeTruthy();
  });

  it('says the day is empty and moves a week ahead', async () => {
    mockData[week] = api.agendaFrom({ tz: 'Asia/Jakarta', items: [] });
    await render(framed(<CalendarScreen />));
    expect(screen.getByTestId('calendar-empty')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('calendar-next'));
    expect(mockPaths).toContain(api.agendaPath('2026-12-14', '2026-12-20'));
    expect(screen.getByTestId('calendar-today')).toBeTruthy();
  });
});

describe('Calendar on a landscape tablet (figcraft Tablet · Kalender)', () => {
  const grid = api.agendaPath('2026-11-30', '2027-01-10');

  it('asks for the six-week month, marks busy days, and shows the picked day beside it with New event', async () => {
    mockWindow = 'expanded';
    mockData[grid] = api.agendaFrom({
      tz: 'Asia/Jakarta',
      items: [rawItem('event:1'), rawItem('event:2', { start: '2026-12-21 03:00:00', stop: '2026-12-21 04:00:00', title: 'Natal prep' })],
    });
    await render(framed(<CalendarScreen />));
    expect(mockPaths).toContain(grid);
    expect(screen.getByTestId('calendar-month-dot-2026-12-07')).toBeTruthy();
    expect(screen.getByTestId('calendar-month-dot-2026-12-21')).toBeTruthy();
    expect(screen.queryByTestId('calendar-month-dot-2026-12-08')).toBeNull();
    expect(screen.getByTestId('calendar-month-2026-12-07').props.accessibilityState).toMatchObject({ selected: true });
    expect(screen.getByText('Rapat Gap Sales')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('calendar-month-2026-12-21'));
    expect(screen.getByText('Natal prep')).toBeTruthy();
    expect(screen.queryByText('Rapat Gap Sales')).toBeNull();
    await fireEvent.press(screen.getByTestId('calendar-add'));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/calendar/new', params: { day: '2026-12-21', zone: 'Asia/Jakarta' } });
  });

  it('steps a whole month, and an empty day says so', async () => {
    mockWindow = 'expanded';
    mockData[grid] = api.agendaFrom({ tz: 'Asia/Jakarta', items: [] });
    await render(framed(<CalendarScreen />));
    expect(screen.getByTestId('calendar-empty')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('calendar-next'));
    expect(mockPaths).toContain(api.agendaPath('2026-12-28', '2027-02-07'));
  });
});

describe('New event', () => {
  it('asks for a title before sending', async () => {
    await render(framed(<NewEventScreen day="2026-12-07" zone="Asia/Jakarta" />));
    await fireEvent.press(screen.getByTestId('calendar-new-save'));
    expect(screen.getByTestId('calendar-new-problem')).toHaveTextContent('Write a title first.');
    expect(mockBearer).not.toHaveBeenCalled();
  });

  it('sends the chosen Jakarta times as UTC and goes back', async () => {
    mockBearer.mockResolvedValue({ event: { ...rawItem('event:7'), description: '', attendees: [] }, replayed: false });
    await render(framed(<NewEventScreen day="2026-12-07" zone="Asia/Jakarta" />));
    await fireEvent.changeText(screen.getByTestId('calendar-new-title'), 'Review alur approval');
    await fireEvent.press(screen.getByTestId('calendar-new-start'));
    await fireEvent.press(screen.getByTestId('calendar-new-slots-15:00'));
    await fireEvent.press(screen.getByTestId('calendar-new-save'));
    expect(mockBearer).toHaveBeenCalledWith(mockAccount, '/kaitech_mobile/calendar/events', {
      method: 'POST',
      body: { title: 'Review alur approval', start: '2026-12-07 08:00:00', stop: '2026-12-07 08:30:00', all_day: false, key: 'k-0000000000000002' },
    });
    expect(mockInvalidate).toHaveBeenCalledWith('u9_a:calendar.');
    expect(mockBack).toHaveBeenCalled();
  });

  it('sends days for an all-day event and shows a refusal', async () => {
    mockBearer.mockRejectedValue(new ApiError('partners_invalid', 400));
    await render(framed(<NewEventScreen day="2026-12-09" zone="Asia/Jakarta" />));
    await fireEvent.changeText(screen.getByTestId('calendar-new-title'), 'Opname');
    await fireEvent.press(screen.getByTestId('calendar-new-all-day'));
    await fireEvent.press(screen.getByTestId('calendar-new-save'));
    expect(mockBearer.mock.calls[0][2].body).toMatchObject({ start: '2026-12-09', stop: '2026-12-09', all_day: true });
    expect(screen.getByTestId('calendar-new-problem')).toHaveTextContent("One of the guests can't be invited.");
    expect(mockBack).not.toHaveBeenCalled();
  });
});

describe('Event detail', () => {
  it('says when in the person zone and saves an answer', async () => {
    mockData[api.eventPath(7)] = api.detailFrom({ event: { ...rawItem('event:7', { my_answer: 'needsAction' }), description: 'Bawa laptop', attendees: [{ partner_id: 3, name: 'Dewi Lestari', answer: 'needsAction' }] } });
    mockBearer.mockResolvedValue({ event: { ...rawItem('event:7', { my_answer: 'tentative' }), description: '', attendees: [] } });
    await render(framed(<EventScreen id={7} zone="Asia/Jakarta" />));
    expect(screen.getByTestId('calendar-event-when')).toHaveTextContent('Monday, December 7, 10.00–11.00');
    expect(screen.getByText('Bawa laptop')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('calendar-answer-tentative'));
    expect(mockBearer).toHaveBeenCalledWith(mockAccount, '/kaitech_mobile/calendar/events/7/answer', { method: 'POST', body: { answer: 'tentative' } });
    expect(mockUpdate.mock.calls[0][0]).toBe('u9_a:calendar.event.7');
    expect(mockInvalidate).toHaveBeenCalledWith('u9_a:calendar.');
  });

  it('formats an all-day span by days only', () => {
    expect(whenText({ start: '2026-12-08 00:00:00', stop: '2026-12-09 00:00:00', allDay: true }, 'Asia/Jakarta', 'en-US')).toBe('Tuesday, December 8 – Wednesday, December 9');
  });
});
