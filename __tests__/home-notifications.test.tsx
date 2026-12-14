import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { measureRendered } from './fixtures/measure';
import { colorsFor } from '../src/theme/tokens';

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
jest.mock('expo-sqlite/kv-store', () => ({ getItemSync: () => null, setItemSync: () => undefined, removeItemSync: () => undefined, getAllKeysSync: () => [] }));
const mockPush = jest.fn();
const mockNavigate = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush, navigate: mockNavigate, back: jest.fn(), canGoBack: () => true, replace: jest.fn() }) }));
const mockOpenURL = jest.fn();
jest.mock('expo-linking', () => ({ openURL: (url: string) => mockOpenURL(url) }));
jest.mock('expo-network', () => require('./fixtures/network').expoNetwork);
jest.mock('../src/auth/session', () => ({
  useSession: () => ({ active: { id: 'u1_a', name: 'Budi', partnerId: 3, userId: 9, origin: 'https://a.test' } }),
  accountKnown: () => true,
  onAccountForgotten: () => () => undefined,
}));
let mockRecording: { account: string } | null = null;
jest.mock('../src/features/mom/recorder', () => ({ useRecording: () => mockRecording }));
let mockConversations: object[] = [];
let mockFeatures: object = { on: ['agents'], coworkerPartnerId: null, kaibotPartnerId: null };
let mockUploads: { key: string; title: string }[] = [];
jest.mock('../src/features/chat/chat', () => ({ useChat: (pick: (state: object) => unknown) => pick({ features: mockFeatures, accountId: 'u1_a', online: true, conversations: mockConversations }), chatClient: () => null }));
jest.mock('../src/features/chat/ui/Avatar', () => ({ Avatar: () => null }));
jest.mock('../src/features/mom/uploads', () => ({ useUploads: (account: string | null) => (account ? mockUploads : []) }));
jest.mock('../src/features/mom/parts', () => {
  const { Text } = jest.requireActual('react-native');
  return { UploadCard: ({ upload }: { upload: { title: string } }) => <Text testID="upload-card">{upload.title}</Text> };
});
const mockRefresh = jest.fn(async () => undefined);
const mockUpdate = jest.fn();
const mockData: Record<string, unknown> = {};
const mockErrors: Record<string, unknown> = {};
jest.mock('../src/api/resource', () => ({
  useResource: (path: string | null) => ({ data: path ? mockData[path] : undefined, loading: false, error: path ? mockErrors[path] : undefined, refresh: mockRefresh, key: path ? 'u1_a:' + path : null }),
  update: (...args: unknown[]) => mockUpdate(...args),
}));
jest.mock('../src/features/discovery/api', () => ({ briefing: jest.fn(), setDailyBriefing: jest.fn() }));
const mockMarkRead = jest.fn();
const mockMarkAll = jest.fn();
const mockInbox = jest.fn();
jest.mock('../src/features/notifications/inbox', () => ({
  ...jest.requireActual('../src/features/notifications/inbox'),
  inbox: (...args: unknown[]) => mockInbox(...args),
  markRead: (...args: unknown[]) => mockMarkRead(...args),
  markAllRead: (...args: unknown[]) => mockMarkAll(...args),
}));
const mockNotice = jest.fn();
jest.mock('../src/ui/undo', () => ({ ...jest.requireActual('../src/ui/undo'), showNotice: (label: string) => mockNotice(label) }));

let mockWindow: 'compact' | 'medium' | 'expanded' | null = null;
jest.mock('../src/layout/windowClass', () => {
  const actual = jest.requireActual('../src/layout/windowClass');
  return { ...actual, useWindowClass: () => (mockWindow ? { windowClass: mockWindow, width: mockWindow === 'compact' ? 411 : 800, height: 1280, landscape: false, short: false } : actual.useWindowClass()) };
});
require('../src/i18n');
const { TeamHome } = require('../src/features/home/TeamHome') as typeof import('../src/features/home/TeamHome');
const { NotificationsScreen } = require('../src/features/notifications/NotificationsScreen') as typeof import('../src/features/notifications/NotificationsScreen');
const { noticesFrom, targetOf } = jest.requireActual('../src/features/notifications/inbox') as typeof import('../src/features/notifications/inbox');
const { homeWaiting, nearDeadlines, nearFailures } = require('../src/features/home/rows') as typeof import('../src/features/home/rows');
const { rowFrom } = require('../src/features/chat/tickets') as typeof import('../src/features/chat/tickets');

const frame = { x: 0, y: 0, width: 360, height: 800 };
const insets = { top: 24, right: 0, bottom: 24, left: 0 };
const framed = (element: React.ReactNode) => <SafeAreaProvider initialMetrics={{ frame, insets }}>{element}</SafeAreaProvider>;
const today = new Date();
const iso = (days: number) => {
  const day = new Date(today);
  day.setDate(day.getDate() + days);
  return `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`;
};
const activity = (id: number, state: string, deadline: string) => ({ id, summary: `Task ${id}`, note: '', typeId: 1, typeName: 'To-Do', category: 'default', deadline, state, resModel: 'crm.lead', resId: 4, resName: 'Lead', modelName: 'Lead', userId: 9, userName: 'Budi', canWrite: true });
const approvalItem = (id: number, needsMe: boolean) => ({ source: 'leave', id, title: `Leave ${id}`, summary: '2 days from Monday', state: 'waiting' as const, needsMe, stage: null, requester: { userId: 1, partnerId: 2, name: 'Rian', photo: null, jobTitle: '', team: '' }, submittedAt: null, decidedAt: null });
const approvalPage = (ids: number[], waiting: number) => ({ sources: [{ key: 'leave', label: 'Leave' }], waiting, items: ids.map((id) => approvalItem(id, true)), next: null });
const ticketRow = (id: number) => rowFrom({ id, number: `TK-${id}`, name: `Ticket ${id}`, state: 'blocked', thread: 'Gudang', channel_id: 4, card_message_id: 90, updated_at: '2026-12-04 05:00:00' })!;

beforeEach(() => {
  for (const mock of [mockPush, mockNavigate, mockOpenURL, mockRefresh, mockUpdate, mockMarkRead, mockMarkAll, mockInbox, mockNotice]) mock.mockReset();
  mockRefresh.mockImplementation(async () => undefined);
  mockWindow = null;
  mockConversations = [];
  mockFeatures = { on: ['agents'], coworkerPartnerId: null, kaibotPartnerId: null };
  mockUploads = [];
  for (const key of Object.keys(mockData)) delete mockData[key];
  for (const key of Object.keys(mockErrors)) delete mockErrors[key];
  mockRecording = null;
});

describe('Beranda', () => {
  test('shows what waits on me (tickets first) and what is due soon, each opening its own place', async () => {
    mockData['activity.discovery'] = { items: [{ kind: 'card', engagement_id: 5, engagement: 'Gudang Contoh', headline: 'Approval PO', count: 1, since: '', packet_id: 31 }, { kind: 'agenda', engagement_id: 5, engagement: 'Gudang Contoh', headline: 'Agenda', count: 1, since: '' }], daily: { on: false, channel: '', reaches: false } };
    mockData['activity.odoo'] = { activities: [activity(1, 'overdue', iso(-1)), activity(2, 'planned', iso(5)), activity(3, 'today', iso(0))], groups: [], meetings: [], truncated: false };
    mockData['tickets.list.waiting'] = { rows: [ticketRow(7)], next: null };
    await render(framed(<TeamHome />));
    const waiting = screen.getByTestId('home-waiting');
    expect(within(waiting).getAllByRole('button').map((node) => node.props.testID)).toEqual(['home-waiting-ticket-7', expect.stringMatching(/^home-waiting-brief-card/)]);
    await fireEvent.press(screen.getByTestId('home-waiting-ticket-7'));
    expect(mockPush).toHaveBeenLastCalledWith({ pathname: '/ticket/[id]', params: { id: '7' } });
    await fireEvent.press(within(waiting).getAllByRole('button')[1]);
    expect(mockPush).toHaveBeenLastCalledWith({ pathname: '/program/card/[id]', params: { id: '31', programme: '5' } });
    expect(screen.getByTestId('home-deadline-1')).toBeTruthy();
    expect(screen.getByTestId('home-deadline-3')).toBeTruthy();
    expect(screen.queryByTestId('home-deadline-2')).toBeNull();
    await fireEvent.press(screen.getByTestId('home-deadlines-head-action'));
    expect(mockNavigate).toHaveBeenLastCalledWith({ pathname: '/tasks', params: { mode: 'tasks' } });
  });

  test('failed recordings leave Due soon for one notice that opens Tasks, hides when dismissed, and comes back for a new failure', async () => {
    const failed = (id: number) => ({ ...activity(id, 'overdue', iso(-10)), summary: 'MoM processing failed', resModel: 'ck.mom.recording' });
    mockData['activity.odoo'] = { activities: [failed(41), failed(42), activity(3, 'today', iso(0))], groups: [], meetings: [], truncated: false };
    const view = await render(framed(<TeamHome />));
    expect(screen.getByTestId('home-deadline-3')).toBeTruthy();
    expect(screen.queryByTestId('home-deadline-41')).toBeNull();
    expect(screen.getByTestId('home-failures')).toHaveTextContent('2 meeting recordings failed to process', { exact: false });
    await fireEvent.press(screen.getByTestId('home-failures-open'));
    expect(mockNavigate).toHaveBeenLastCalledWith({ pathname: '/tasks', params: { mode: 'tasks' } });
    await act(async () => fireEvent.press(screen.getByTestId('home-failures-dismiss')));
    expect(screen.queryByTestId('home-failures')).toBeNull();
    mockData['activity.odoo'] = { activities: [failed(41), failed(42), failed(43)], groups: [], meetings: [], truncated: false };
    await view.rerender(framed(<TeamHome />));
    expect(screen.getByTestId('home-failures')).toHaveTextContent('1 meeting recording failed to process', { exact: false });
    expect(screen.getByTestId('home-deadlines-none')).toBeTruthy();
  });

  test('an approval waiting on me sits first under Menunggu Anda, counts every waiting approval, and opens its detail', async () => {
    mockData['activity.odoo'] = { activities: [], groups: [], meetings: [], truncated: false };
    mockData['tickets.list.waiting'] = { rows: [ticketRow(7)], next: null };
    mockData['approvals.waiting.all'] = approvalPage([4], 3);
    await render(framed(<TeamHome />));
    const waiting = screen.getByTestId('home-waiting');
    expect(within(waiting).getAllByRole('button').map((node) => node.props.testID)).toEqual(['home-waiting-approval-leave-4', 'home-waiting-ticket-7']);
    expect(screen.getByTestId('home-waiting-head')).toHaveTextContent('4', { exact: false });
    await fireEvent.press(screen.getByTestId('home-waiting-approval-leave-4'));
    expect(mockPush).toHaveBeenLastCalledWith({ pathname: '/approvals/[source]/[id]', params: { source: 'leave', id: '4' } });
    await fireEvent.press(screen.getByTestId('home-waiting-approvals'));
    expect(mockPush).toHaveBeenLastCalledWith('/approvals');
  });

  test('a landscape tablet puts the agenda, uploads and recent chats in a 420 dp column beside the main list', async () => {
    mockWindow = 'expanded';
    mockData['activity.odoo'] = { activities: [], groups: [], meetings: [{ id: 5, name: 'Rapat Gap Sales', start: '2026-12-06 03:00:00', allDay: false }], truncated: false };
    mockConversations = [
      { id: 7, name: 'Tim Discovery', partnerId: null, photo: null, archived: null, last: { text: 'Stok selisih aku cek sore ini' } },
      { id: 8, name: 'Arsip lama', partnerId: null, photo: null, archived: true, last: null },
    ];
    mockUploads = [{ key: 'u1', title: 'rapat-gudang.m4a' }];
    await render(framed(<TeamHome />));
    const side = screen.getByTestId('home-side');
    expect(StyleSheet.flatten(side.props.style).width).toBe(420);
    expect(within(side).getByTestId('home-meetings')).toBeTruthy();
    expect(within(side).getByTestId('upload-card')).toHaveTextContent('rapat-gudang.m4a');
    expect(within(side).getByTestId('home-chat-7')).toHaveTextContent('Stok selisih aku cek sore ini', { exact: false });
    expect(within(side).queryByTestId('home-chat-8')).toBeNull();
    await fireEvent.press(within(side).getByTestId('home-chat-7'));
    expect(mockNavigate).toHaveBeenLastCalledWith({ pathname: '/', params: { channel: '7' } });
    await fireEvent.press(within(side).getByTestId('home-agenda-head-action'));
    expect(mockPush).toHaveBeenLastCalledWith('/calendar');
  });

  test.each([
    ['leave out', ['agents', 'kaibot'], false],
    ['keep', ['agents'], true],
  ])('recent chats %s the house bot chat when the server features are %j', async (_, on, houseShown) => {
    mockWindow = 'expanded';
    mockData['activity.odoo'] = { activities: [], groups: [], meetings: [], truncated: false };
    mockConversations = [
      { id: 7, type: 'chat', name: 'KaiBot', partnerId: 90, photo: null, archived: null, last: { text: 'Siap' } },
      { id: 9, type: 'chat', name: 'KaiBot', partnerId: 77, photo: null, archived: null, last: { text: 'Tugas siap' } },
    ];
    mockFeatures = { on, coworkerPartnerId: 90, kaibotPartnerId: 77 };
    await render(framed(<TeamHome />));
    expect(screen.getByTestId('home-chat-9')).toBeTruthy();
    expect(!!screen.queryByTestId('home-chat-7')).toBe(houseShown);
  });

  test('without meetings or chats the tablet column says so', async () => {
    mockWindow = 'expanded';
    mockData['activity.odoo'] = { activities: [], groups: [], meetings: [], truncated: false };
    await render(framed(<TeamHome />));
    expect(screen.getByTestId('home-meetings-none')).toBeTruthy();
    expect(screen.getByTestId('home-chats-none')).toBeTruthy();
    expect(screen.queryByTestId('home-uploads-head')).toBeNull();
  });

  test('every waiting approval shown on Beranda leaves no extra link', async () => {
    mockData['activity.odoo'] = { activities: [], groups: [], meetings: [], truncated: false };
    mockData['approvals.waiting.all'] = approvalPage([4], 1);
    await render(framed(<TeamHome />));
    expect(screen.getByTestId('home-waiting-approval-leave-4')).toBeTruthy();
    expect(screen.queryByTestId('home-waiting-approvals')).toBeNull();
  });

  test('Record starts a new meeting, or returns to the recording this account is making', async () => {
    mockData['activity.odoo'] = { activities: [], groups: [], meetings: [], truncated: false };
    mockWindow = 'compact';
    const view = await render(framed(<TeamHome />));
    await fireEvent.press(screen.getByTestId('home-record'));
    expect(mockPush).toHaveBeenLastCalledWith('/mom/new');
    mockRecording = { account: 'u1_a' };
    await view.rerender(framed(<TeamHome />));
    await fireEvent.press(screen.getByTestId('home-record'));
    expect(mockPush).toHaveBeenLastCalledWith('/mom/record');
    mockWindow = 'medium';
    await view.rerender(framed(<TeamHome />));
    expect(screen.queryByTestId('home-record')).toBeNull();
  });

  test('nothing waiting and nothing due says so; no dead placeholder for attendance', async () => {
    mockData['activity.discovery'] = { items: [], daily: { on: false, channel: '', reaches: false } };
    mockData['activity.odoo'] = { activities: [], groups: [], meetings: [], truncated: false };
    await render(framed(<TeamHome />));
    expect(screen.getByTestId('home-waiting-none')).toBeTruthy();
    expect(screen.getByTestId('home-deadlines-none')).toBeTruthy();
    expect(screen.queryByText(/absen/i)).toBeNull();
  });

  test('before anything loads it draws the skeleton, and a failed first load offers Try again', async () => {
    const view = await render(framed(<TeamHome />));
    const skeleton = screen.getByTestId('home-loading');
    expect(StyleSheet.flatten(skeleton.props.style)).toMatchObject({ gap: 14 });
    type Node = { props: { style?: object }; children: readonly (Node | string)[] };
    const walk = (node: Node): Node[] => [node, ...node.children.flatMap((child) => (typeof child === 'string' ? [] : walk(child)))];
    const widths = (height: number) =>
      walk(skeleton as unknown as Node)
        .map((node) => StyleSheet.flatten(node.props.style) as { width?: number; height?: number } | undefined)
        .filter((style) => style?.height === height)
        .map((style) => style?.width);
    expect(widths(14)).toEqual([190, 170, 200, 180, 200]);
    expect(widths(12)).toEqual([150, 200, 120, 110, 130]);
    mockErrors['activity.odoo'] = new Error('server');
    await view.rerender(framed(<TeamHome />));
    await fireEvent.press(screen.getByText('Try again'));
    expect(mockRefresh).toHaveBeenCalled();
  });

  test('the bell opens Notifications and its dot and label carry the unread count', async () => {
    mockData['activity.odoo'] = { activities: [], groups: [], meetings: [], truncated: false };
    mockData['notifications.inbox'] = { items: [{ id: 1 }, { id: 2 }], more: false };
    await render(framed(<TeamHome />));
    expect(screen.getByTestId('home-notifications-dot')).toBeTruthy();
    expect(screen.getByTestId('home-notifications').props.accessibilityLabel).toBe('Notifications, 2 unread');
    await fireEvent.press(screen.getByTestId('home-notifications'));
    expect(mockPush).toHaveBeenLastCalledWith('/notifications');
  });

  test('a full first inbox page reads as at least that many unread', async () => {
    mockData['activity.odoo'] = { activities: [], groups: [], meetings: [], truncated: false };
    mockData['notifications.inbox'] = { items: Array.from({ length: 30 }, (_, index) => ({ id: index + 1 })), more: true };
    await render(framed(<TeamHome />));
    expect(screen.getByTestId('home-notifications').props.accessibilityLabel).toBe('Notifications, at least 30 unread');
  });

  test('today’s meeting row records with one tap', async () => {
    mockData['activity.odoo'] = { activities: [], groups: [], meetings: [{ id: 3, name: 'Rapat Gap Sales', start: '2026-12-04 03:00:00', allDay: false }], truncated: false };
    await render(framed(<TeamHome />));
    await fireEvent.press(screen.getByTestId('home-meeting-record-3'));
    expect(mockPush).toHaveBeenLastCalledWith('/mom/new');
  });
});

describe('home rows', () => {
  test('waiting puts tickets before Discovery items and keeps only Discovery items that wait on me', () => {
    const rows = homeWaiting([], 'Approvals', [ticketRow(1)], [
      { kind: 'agenda', engagement_id: 1, engagement: 'P', headline: 'A', count: 1, since: '' },
      { kind: 'coworker_asks', engagement_id: 1, engagement: 'P', headline: 'Q', count: 1, since: '', conversation_id: 8 },
    ]);
    expect(rows.map((row) => row.kind)).toEqual(['ticket', 'briefing']);
    expect(rows[1].title).toBe('Q');
  });

  test('approvals that wait on me come first, labelled with their summary; running ones stay off Beranda', () => {
    const rows = homeWaiting([approvalItem(4, true), approvalItem(5, false)], 'Approvals', [ticketRow(1)], []);
    expect(rows.map((row) => row.key)).toEqual(['approval-leave-4', 'ticket-1']);
    expect(rows[0].detail).toBe('Approvals · 2 days from Monday');
  });

  test('due soon is late, today or tomorrow', () => {
    const near = nearDeadlines([activity(1, 'overdue', iso(-3)), activity(2, 'planned', iso(1)), activity(3, 'planned', iso(2))] as never, today);
    expect(near.map((row) => row.id)).toEqual([1, 2]);
  });

  test('a failed recording counts as a system failure, never as a task due soon', () => {
    const rows = [activity(1, 'overdue', iso(-3)), { ...activity(2, 'overdue', iso(-9)), resModel: 'ck.mom.recording' }, { ...activity(3, 'planned', iso(4)), resModel: 'ck.mom.recording' }];
    expect(nearDeadlines(rows as never, today).map((row) => row.id)).toEqual([1]);
    expect(nearFailures(rows as never, today).map((row) => row.id)).toEqual([2]);
  });
});

describe('Notifikasi', () => {
  const notice = (id: number, model: string, over: Record<string, unknown> = {}) => ({ id, title: `Note ${id}`, body: 'Body', author: 'Sari', at: Date.UTC(2026, 11, 4, 5), model, resId: 4, kind: 'comment', unread: true, ...over });

  test('lists inbox items; a tap marks it read and opens its place', async () => {
    mockData['notifications.inbox'] = { items: [notice(1, 'discuss.channel'), notice(2, 'ck.engagement'), notice(3, 'crm.lead'), notice(4, 'project.task', { resId: 4185 })], more: false };
    mockMarkRead.mockResolvedValue(true);
    await render(framed(<NotificationsScreen />));
    await act(async () => fireEvent.press(screen.getByTestId('notification-open-1')));
    expect(mockMarkRead).toHaveBeenCalledWith(expect.objectContaining({ id: 'u1_a' }), [1]);
    expect(mockNavigate).toHaveBeenLastCalledWith({ pathname: '/', params: { channel: '4', message: '1' } });
    await act(async () => fireEvent.press(screen.getByTestId('notification-open-2')));
    expect(mockNavigate).toHaveBeenLastCalledWith('/discovery');
    await act(async () => fireEvent.press(screen.getByTestId('notification-open-3')));
    expect(mockOpenURL).toHaveBeenLastCalledWith('https://a.test/odoo/crm.lead/4');
    await act(async () => fireEvent.press(screen.getByTestId('notification-open-4')));
    expect(mockPush).toHaveBeenLastCalledWith({ pathname: '/task/[id]', params: { id: '4185' } });
    expect(mockOpenURL).toHaveBeenCalledTimes(1);
  });

  test('marking one read removes it, and a refusal is said', async () => {
    mockData['notifications.inbox'] = { items: [notice(1, 'discuss.channel')], more: false };
    mockMarkRead.mockResolvedValueOnce(true);
    await render(framed(<NotificationsScreen />));
    await act(async () => fireEvent.press(screen.getByTestId('notification-read-1')));
    const change = mockUpdate.mock.calls[0][1] as (page: { items: { id: number }[] }) => { items: unknown[] };
    expect(change({ items: [{ id: 1 }, { id: 2 }] }).items).toEqual([{ id: 2 }]);
    mockMarkRead.mockRejectedValueOnce(Object.assign(new Error('x'), { code: 'server' }));
    await act(async () => fireEvent.press(screen.getByTestId('notification-read-1')));
    expect(mockNotice).toHaveBeenCalled();
  });

  test('Mark all read clears the list on the server and on screen', async () => {
    mockData['notifications.inbox'] = { items: [notice(1, 'discuss.channel'), notice(2, 'crm.lead')], more: false };
    mockMarkAll.mockResolvedValueOnce(undefined);
    await render(framed(<NotificationsScreen />));
    await act(async () => fireEvent.press(screen.getByTestId('notifications-read-all')));
    expect(mockMarkAll).toHaveBeenCalled();
    const change = mockUpdate.mock.calls.at(-1)?.[1] as () => { items: unknown[] };
    expect(change().items).toEqual([]);
  });

  test('draws the Notifikasi frame: spine bar that owns the status bar inset with a settings gear, an All chip without a count, and tiles tinted by kind', async () => {
    mockData['notifications.inbox'] = { items: [notice(1, 'discuss.channel'), notice(2, 'ck.engagement'), notice(3, 'mail.activity')], more: false };
    mockWindow = 'compact';
    const view = await render(framed(<NotificationsScreen />));
    const box = measureRendered(view.toJSON(), frame.width);
    expect(box['notifications-bar'].height).toBe(56);
    expect(screen.getByTestId('notifications').props.edges).toMatchObject({ top: 'off' });
    expect(within(screen.getByTestId('notifications')).getByTestId('push-header-top').props.edges).toMatchObject({ top: 'additive' });
    expect(screen.getByTestId('notifications-filter-all')).toHaveTextContent('All', { exact: true });
    const colors = colorsFor('light');
    const tint = (id: number) => StyleSheet.flatten(screen.getByTestId(`notification-tile-${id}`).props.style).backgroundColor;
    expect([tint(1), tint(2), tint(3)]).toEqual([colors.select, colors.warnBand, colors.neutralBand]);
    await fireEvent.press(screen.getByTestId('notifications-settings'));
    expect(mockPush).toHaveBeenCalledWith('/settings/notifications');
  });

  test('Needs action holds notices on records where an open activity waits on me; Info holds the rest', async () => {
    mockData['notifications.inbox'] = { items: [notice(1, 'discuss.channel'), notice(2, 'crm.lead'), notice(3, 'crm.lead', { resId: 9 }), notice(5, 'project.task', { resId: 77 })], more: false };
    mockData['activity.odoo'] = { activities: [activity(1, 'today', iso(0))], groups: [], meetings: [], truncated: false };
    mockData['tasks.project.mine'] = { rows: [{ id: 77 }], total: 1 };
    await render(framed(<NotificationsScreen />));
    expect(screen.getByTestId('notifications-filter-action')).toHaveTextContent('Needs action 2', { exact: true });
    await fireEvent.press(screen.getByTestId('notifications-filter-action'));
    expect(screen.getByTestId('notification-2')).toBeTruthy();
    expect(screen.getByTestId('notification-5')).toBeTruthy();
    expect(screen.queryByTestId('notification-1')).toBeNull();
    expect(screen.queryByTestId('notification-3')).toBeNull();
    await fireEvent.press(screen.getByTestId('notifications-filter-info'));
    expect(screen.queryByTestId('notification-2')).toBeNull();
    expect(screen.getByTestId('notification-1')).toBeTruthy();
    expect(screen.getByTestId('notification-3')).toBeTruthy();
  });

  test('an empty inbox says the reader is caught up; a failed load offers Try again', async () => {
    mockData['notifications.inbox'] = { items: [], more: false };
    const view = await render(framed(<NotificationsScreen />));
    expect(screen.getByTestId('notifications-empty')).toBeTruthy();
    delete mockData['notifications.inbox'];
    mockErrors['notifications.inbox'] = new Error('server');
    await view.rerender(framed(<NotificationsScreen />));
    await fireEvent.press(screen.getByText('Try again'));
    expect(mockRefresh).toHaveBeenCalled();
  });

  test('reads the Odoo inbox store into rows and says where each one leads', () => {
    const page = noticesFrom({
      messages: [11, 12],
      data: {
        'mail.message': [
          { id: 11, model: 'discuss.channel', res_id: 4, record_name: 'Gudang', body: ['markup', '<p>Hi <b>Budi</b></p>'], author_id: 5, date: '2026-12-04 05:00:00', message_type: 'comment' },
          { id: 12, model: 'crm.lead', res_id: 8, record_name: 'Big deal', body: '', subtype_id: { id: 2, description: 'Stage changed' }, author_id: 6, date: '2026-12-04 04:00:00', message_type: 'notification' },
        ],
        'res.partner': [{ id: 5, name: 'Sari' }, { id: 6, name: 'Dewi' }],
      },
    });
    expect(page.items.map((item) => [item.id, item.title, item.body, item.author])).toEqual([
      [11, 'Gudang', 'Hi Budi', 'Sari'],
      [12, 'Big deal', 'Stage changed', 'Dewi'],
    ]);
    expect(page.more).toBe(false);
    expect(targetOf(page.items[0])).toEqual({ kind: 'chat', channelId: 4, messageId: 11 });
    expect(targetOf(page.items[1])).toEqual({ kind: 'web', model: 'crm.lead', id: 8 });
    expect(targetOf({ ...page.items[1], model: 'project.task', resId: 4185 })).toEqual({ kind: 'task', id: 4185 });
    expect(noticesFrom(null)).toEqual({ items: [], more: false });
  });
});
