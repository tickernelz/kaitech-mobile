import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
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
const mockKv = new Map<string, string>();
jest.mock('expo-sqlite/kv-store', () => ({
  getItemSync: (key: string) => mockKv.get(key) ?? null,
  setItemSync: (key: string, value: string) => void mockKv.set(key, value),
  removeItemSync: (key: string) => void mockKv.delete(key),
  getAllKeysSync: () => [...mockKv.keys()],
}));
const mockPush = jest.fn();
const mockSetParams = jest.fn();
let mockParams: Record<string, string> = {};
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, back: jest.fn(), navigate: jest.fn(), setParams: mockSetParams }),
  useLocalSearchParams: () => mockParams,
  useFocusEffect: () => undefined,
}));
jest.mock('expo-linking', () => ({ openURL: jest.fn() }));
jest.mock('expo-network', () => require('./fixtures/network').expoNetwork);
const mockForgotten = new Set<(id: string) => void>();
let mockActiveId = 'u1_a';
jest.mock('../src/auth/session', () => ({
  useSession: () => ({ active: { id: mockActiveId, name: 'Budi Santoso', partnerId: 3, userId: 9, origin: 'https://a.test' } }),
  accountKnown: () => true,
  onAccountForgotten: (listener: (id: string) => void) => {
    mockForgotten.add(listener);
    return () => mockForgotten.delete(listener);
  },
}));
jest.mock('../src/ui/RowActions', () => ({ RowActions: ({ children }: { children: (bind: object) => unknown }) => children({}) }));
jest.mock('../src/features/activity/ScheduleSheet', () => ({ ScheduleSheet: () => null }));
jest.mock('../src/features/activity/ActivitySheet', () => {
  const { Text } = jest.requireActual('react-native');
  return { ActivitySheet: ({ inline, activity }: { inline?: boolean; activity: { id: number } }) => <Text testID={inline ? 'activity-panel' : 'activity-sheet'}>{String(activity.id)}</Text> };
});
const mockAccept = jest.fn(async () => true);
const mockDrop = jest.fn(async () => true);
jest.mock('../src/features/tasks/suggestions', () => ({
  ...jest.requireActual('../src/features/tasks/suggestions'),
  acceptSuggestion: (...args: unknown[]) => mockAccept(...(args as [])),
  dropSuggestion: (...args: unknown[]) => mockDrop(...(args as [])),
}));
let mockConfirmed = true;
jest.mock('../src/ui/dialog', () => ({ ...jest.requireActual('../src/ui/dialog'), confirm: async () => mockConfirmed }));
const mockMarkDone = jest.fn();
jest.mock('../src/features/activity/odoo', () => ({ ...jest.requireActual('../src/features/activity/odoo'), markDone: (...args: unknown[]) => mockMarkDone(...args) }));

type Page = { rows: TicketRow[]; next: number | null };
type TicketRow = import('../src/features/chat/tickets').TicketRow;
const mockPages: Record<string, Page | undefined> = {};
const mockErrors: Record<string, unknown> = {};
const mockRefresh = jest.fn(async () => undefined);
const mockUpdate = jest.fn();
const activity = (id: number, state: string, over: Record<string, unknown> = {}) => ({
  id,
  summary: `Task ${id}`,
  note: '',
  typeId: 1,
  typeName: 'To-Do',
  category: 'default',
  deadline: '2026-12-04',
  state,
  resModel: 'crm.lead',
  resId: 4,
  resName: 'Lead',
  modelName: 'Lead',
  userId: 9,
  userName: 'Budi',
  canWrite: true,
  ...over,
});
let mockMine: unknown = { activities: [], groups: [], meetings: [], truncated: false };
type TaskPage = import('../src/features/tasks/project').TaskPage;
const mockTasks: Record<string, TaskPage | undefined> = {};
let mockSuggestions: unknown = undefined;
const projectTask = (id: number, over: Partial<import('../src/features/tasks/project').ProjectTask> = {}) => ({
  id,
  name: `Project task ${id}`,
  projectId: 4,
  projectName: 'IT Internal',
  stageId: 9,
  stageName: 'To Do',
  userIds: [9],
  userNames: ['Budi Santoso'],
  deadline: '',
  reminder: '',
  priority: 0,
  state: '01_in_progress',
  ...over,
});
const mockTasksCall = jest.fn();
const mockFinish = jest.fn();
jest.mock('../src/features/tasks/project', () => ({
  ...jest.requireActual('../src/features/tasks/project'),
  tasks: (...args: unknown[]) => mockTasksCall(...args),
  finish: (...args: unknown[]) => mockFinish(...args),
}));
jest.mock('../src/features/tasks/TaskDetail', () => {
  const { Text } = jest.requireActual('react-native');
  return { TaskDetail: ({ id }: { id: number }) => <Text testID="task-panel">{String(id)}</Text> };
});
jest.mock('../src/features/tasks/NewTaskSheet', () => {
  const { Text } = jest.requireActual('react-native');
  return { NewTaskSheet: () => <Text testID="task-new-stub">new</Text> };
});
jest.mock('../src/auth/useAccess', () => ({ useCan: () => true }));
jest.mock('../src/api/resource', () => ({
  useResource: (path: string | null) => {
    if (path === null) return { data: undefined, loading: false, error: undefined, refresh: mockRefresh, key: null };
    if (path === 'activity.odoo') return { data: mockMine, loading: false, error: undefined, refresh: mockRefresh, key: 'u1_a:' + path };
    if (path.startsWith('tasks.project.')) {
      const whose = path.replace('tasks.project.', '');
      return { data: mockTasks[whose], loading: mockTasks[whose] === undefined && !mockErrors[path], error: mockErrors[path], refresh: mockRefresh, key: 'u1_a:' + path };
    }
    if (path === 'tasks.suggestions') return { data: mockSuggestions, loading: false, error: undefined, refresh: mockRefresh, key: 'u1_a:' + path };
    const scope = path.replace('tickets.list.', '');
    return { data: mockPages[scope], loading: mockPages[scope] === undefined && !mockErrors[scope], error: mockErrors[scope], refresh: mockRefresh, key: 'u1_a:' + path };
  },
  update: (...args: unknown[]) => mockUpdate(...args),
}));
let mockAgents = true;
let mockAccountId: string | null = 'u1_a';
jest.mock('../src/features/chat/chat', () => ({
  useChat: (pick: (state: object) => unknown) => pick({ features: { on: mockAgents ? ['agents'] : [] }, accountId: mockAccountId, online: true }),
  chatClient: () => null,
}));
const mockTicketPage = jest.fn();
const mockRead = jest.fn();
const mockNoticeListeners = new Set<(notice: { ticketId: number }) => void>();
jest.mock('../src/features/chat/tickets', () => ({
  ...jest.requireActual('../src/features/chat/tickets'),
  ticketPage: (...args: unknown[]) => mockTicketPage(...args),
  readTicket: (...args: unknown[]) => mockRead(...args),
  onTicketNotice: (listener: (notice: { ticketId: number }) => void) => {
    mockNoticeListeners.add(listener);
    return () => mockNoticeListeners.delete(listener);
  },
}));
const mockNotice = jest.fn();
jest.mock('../src/ui/undo', () => ({ ...jest.requireActual('../src/ui/undo'), showNotice: (label: string) => mockNotice(label) }));
const mockWindow: { short: boolean; split: boolean } = { short: false, split: false };
jest.mock('../src/layout/windowClass', () => ({
  ...jest.requireActual('../src/layout/windowClass'),
  useWindowClass: () => ({ windowClass: mockWindow.split ? 'expanded' : 'compact', width: mockWindow.split ? 1192 : 360, height: mockWindow.short ? 360 : 800, landscape: mockWindow.short, short: mockWindow.short }),
}));

require('../src/i18n');
const { TasksScreen } = require('../src/features/tasks/TasksScreen') as typeof import('../src/features/tasks/TasksScreen');
const { ticketSections, matches, noFilter } = require('../src/features/tasks/ticketRows') as typeof import('../src/features/tasks/ticketRows');
const { rowFrom } = jest.requireActual('../src/features/chat/tickets') as typeof import('../src/features/chat/tickets');

const frame = { x: 0, y: 0, width: 360, height: 800 };
const insets = { top: 24, right: 0, bottom: 24, left: 0 };
const show = () => render(<SafeAreaProvider initialMetrics={{ frame, insets }}><TasksScreen /></SafeAreaProvider>);

const rows = (raw: Record<string, unknown>[]) => raw.map((one) => rowFrom(one)!);
const ticket = (id: number, state: string, over: Record<string, unknown> = {}) => ({
  id,
  number: `TK-${id}`,
  name: `Ticket ${id}`,
  state,
  waiting_on: state === 'blocked' ? 'requester_question' : 'none',
  requester: 'Ani',
  agent: 'KaiBot',
  thread: 'Gudang',
  channel_id: 4,
  card_message_id: 90 + id,
  last_checkpoint: { body: `step of ${id}` },
  updated_at: `2026-12-0${id} 05:00:00`,
  ...over,
});

function selected(testID: string): boolean {
  return Boolean(screen.getByTestId(testID).props.accessibilityState?.selected);
}

beforeEach(() => {
  mockForgotten.forEach((listener) => listener('u1_a'));
  mockKv.clear();
  mockPush.mockClear();
  mockSetParams.mockClear();
  mockParams = {};
  mockRefresh.mockClear();
  mockUpdate.mockClear();
  mockMarkDone.mockReset();
  mockTicketPage.mockReset();
  mockRead.mockReset();
  mockNotice.mockClear();
  mockNoticeListeners.clear();
  mockAgents = true;
  mockAccountId = 'u1_a';
  mockWindow.short = false;
  mockWindow.split = false;
  mockActiveId = 'u1_a';
  mockMine = { activities: [], groups: [], meetings: [], truncated: false };
  for (const key of Object.keys(mockTasks)) delete mockTasks[key];
  mockTasks.mine = { rows: [], total: 0 };
  mockTasks.followed = { rows: [], total: 0 };
  mockTasks.assigned = { rows: [], total: 0 };
  mockTasksCall.mockReset();
  mockFinish.mockReset();
  mockSuggestions = undefined;
  mockConfirmed = true;
  mockAccept.mockClear();
  mockDrop.mockClear();
  for (const key of Object.keys(mockPages)) delete mockPages[key];
  for (const key of Object.keys(mockErrors)) delete mockErrors[key];
});

describe('Tugas mode', () => {
  test('groups my project tasks by due date, with activities on other records under Needs action first and my task reminders folded into their task', async () => {
    jest.useFakeTimers({ now: new Date(2026, 11, 14, 10, 0), doNotFake: ['nextTick', 'setImmediate', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'requestAnimationFrame', 'cancelAnimationFrame', 'queueMicrotask'] });
    mockMine = { activities: [activity(1, 'overdue'), activity(2, 'today', { resModel: 'project.task', resId: 51 })], groups: [], meetings: [], truncated: false, merged: [2] };
    mockTasks.mine = {
      rows: [
        projectTask(50, { deadline: '2026-12-13' }),
        projectTask(51, { reminder: '2026-12-14' }),
        projectTask(52, { deadline: '2026-12-20 00:00:00' }),
      ],
      total: 3,
    };
    await show();
    const order = screen.getAllByTestId(/^activities-section-/).map((node) => node.props.testID);
    expect(order).toEqual(['activities-section-action', 'activities-section-overdue', 'activities-section-today', 'activities-section-planned']);
    expect(screen.getByTestId('activities-section-action')).toHaveTextContent('Needs action', { exact: false });
    expect(screen.getByTestId('activity-open-1')).toBeTruthy();
    expect(screen.queryByTestId('activity-open-2')).toBeNull();
    expect(screen.getByTestId('task-open-50')).toHaveTextContent('Late', { exact: false });
    expect(screen.getByTestId('task-open-51')).toHaveTextContent('Today', { exact: false });
    expect(screen.getByTestId('task-open-50')).toHaveTextContent('IT Internal · To Do', { exact: false });
    expect(screen.queryByTestId('activities-filter')).toBeNull();
    jest.useRealTimers();
  });

  test('a project task opens its own screen on a phone, and its check marks it done on the server; a refusal is said', async () => {
    mockTasks.mine = { rows: [projectTask(60, { projectId: null, projectName: '', stageId: null, stageName: '' })], total: 1 };
    mockFinish.mockResolvedValueOnce(true);
    await show();
    expect(screen.getByTestId('task-open-60')).toHaveTextContent('Personal', { exact: false });
    await act(async () => fireEvent.press(screen.getByTestId('task-open-60')));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/task/[id]', params: { id: '60' } });
    await act(async () => fireEvent.press(screen.getByTestId('task-done-60')));
    expect(mockFinish).toHaveBeenCalledWith(expect.objectContaining({ id: 'u1_a' }), 60);
    expect(mockRefresh).toHaveBeenCalled();
    mockFinish.mockRejectedValueOnce(Object.assign(new Error('forbidden'), { code: 'forbidden' }));
    await act(async () => fireEvent.press(screen.getByTestId('task-done-60')));
    expect(mockNotice).toHaveBeenLastCalledWith(expect.not.stringContaining('done'));
  });

  test('the list asks for the next page at its end and keeps the rows it has; a failed page offers Try again', async () => {
    mockTasks.mine = { rows: [projectTask(100), projectTask(101)], total: 3 };
    mockTasksCall.mockRejectedValueOnce(new Error('network')).mockResolvedValueOnce({ rows: [projectTask(200)], total: 3 });
    await show();
    expect(screen.queryByTestId('task-open-200')).toBeNull();
    await act(async () => fireEvent(screen.getByTestId('tasks-list'), 'endReached'));
    expect(mockTasksCall).toHaveBeenCalledWith(expect.objectContaining({ id: 'u1_a' }), 'mine', 2);
    expect(screen.getByTestId('tasks-more-retry')).toBeTruthy();
    await act(async () => fireEvent.press(screen.getByTestId('tasks-more-retry')));
    expect(screen.getByTestId('task-open-100')).toBeTruthy();
    expect(screen.getByTestId('task-open-200')).toBeTruthy();
    expect(screen.queryByTestId('tasks-more-retry')).toBeNull();
    await act(async () => fireEvent(screen.getByTestId('tasks-list'), 'endReached'));
    expect(mockTasksCall).toHaveBeenCalledTimes(2);
  });

  test('a task title keeps one line at normal text size and wraps to two at large text', async () => {
    mockMine = { activities: [activity(2, 'overdue')], groups: [], meetings: [], truncated: false };
    const dimensions = jest.spyOn(require('react-native/Libraries/Utilities/useWindowDimensions'), 'default');
    for (const [fontScale, lines] of [
      [1, 1],
      [1.3, 2],
    ]) {
      dimensions.mockReturnValue({ width: 390, height: 844, scale: 3, fontScale });
      await show();
      expect(within(screen.getByTestId('activity-open-2')).getAllByText(/./)[0].props.numberOfLines).toBe(lines);
    }
    dimensions.mockRestore();
  });

  test('the round check marks a task done on the server and refreshes; a refusal is said, not swallowed', async () => {
    mockMine = { activities: [activity(5, 'today')], groups: [], meetings: [], truncated: false };
    mockMarkDone.mockResolvedValueOnce(true);
    await show();
    const check = screen.getByTestId('activity-done-5');
    expect(check.props.accessibilityRole).toBe('checkbox');
    expect(StyleSheet.flatten(check.props.style)).toMatchObject({ width: 48, height: 48 });
    await act(async () => fireEvent.press(check));
    expect(mockMarkDone).toHaveBeenCalledWith(expect.objectContaining({ id: 'u1_a' }), 5, '');
    expect(mockRefresh).toHaveBeenCalled();
    mockMarkDone.mockRejectedValueOnce(Object.assign(new Error('forbidden'), { code: 'forbidden' }));
    await act(async () => fireEvent.press(screen.getByTestId('activity-done-5')));
    expect(mockNotice).toHaveBeenCalledTimes(2);
  });

  test('I assigned shows who owns each task and offers no done check, since the owner closes it', async () => {
    mockTasks.assigned = { rows: [projectTask(7, { userIds: [12], userNames: ['Sari'] })], total: 1 };
    await show();
    await fireEvent.press(screen.getByTestId('tasks-whose-assigned'));
    expect(screen.queryByTestId('task-done-7')).toBeNull();
    expect(screen.getByTestId('task-open-7')).toHaveTextContent('Sari', { exact: false });
  });

  test('the three task segments sit in a scrolling strip aligned with the list, so a long label is never squeezed at 360 dp', async () => {
    await show();
    for (const side of ['mine', 'followed', 'assigned']) {
      const segment = screen.getByTestId(`tasks-whose-${side}`);
      expect(StyleSheet.flatten(segment.props.style)).toMatchObject({ flexGrow: 0, flexShrink: 0 });
    }
    expect(StyleSheet.flatten(screen.getByTestId('tasks-whose').parent?.parent?.props.contentContainerStyle)).toMatchObject({ paddingHorizontal: 0 });
  });

  test('I follow lists open tasks others hold that I follow, with their owner and no done check', async () => {
    mockTasks.followed = { rows: [projectTask(8, { userIds: [14], userNames: ['Rian'] })], total: 1 };
    await show();
    expect(screen.getByTestId('tasks-whose-followed')).toHaveTextContent('I follow');
    await fireEvent.press(screen.getByTestId('tasks-whose-followed'));
    expect(screen.queryByTestId('task-done-8')).toBeNull();
    expect(screen.getByTestId('task-open-8')).toHaveTextContent('Rian', { exact: false });
  });

  test('a failed first load of tasks offers Try again instead of an empty list', async () => {
    mockTasks.mine = undefined;
    mockErrors['tasks.project.mine'] = Object.assign(new Error('network'), { code: 'network' });
    await show();
    expect(screen.queryByTestId('activities-empty')).toBeNull();
    expect(screen.getByTestId('activities-error')).toBeTruthy();
  });

  test('Coworker suggestions sit above my tasks: Accept agrees a ready one, one without owner or date opens the meeting tasks, Reject asks first', async () => {
    const suggestion = { id: 31, name: 'Recount warehouse A', meetingId: 12, meeting: 'Interview Budi', proposedAt: '', urgency: 'high', ready: true };
    mockSuggestions = [suggestion, { ...suggestion, id: 32, name: 'Close the books', ready: false, urgency: '' }];
    await show();
    const first = screen.getByTestId('suggestion-31');
    expect(within(first).getByText('Suggested')).toBeTruthy();
    expect(within(first).getByText('High')).toBeTruthy();
    expect(within(first).getByText('From Interview Budi')).toBeTruthy();
    expect(within(screen.getByTestId('suggestion-32')).queryByText('High')).toBeNull();
    await act(async () => fireEvent.press(screen.getByTestId('suggestion-accept-31')));
    expect(mockAccept).toHaveBeenCalledWith(expect.objectContaining({ id: 'u1_a' }), 31);
    expect(mockRefresh).toHaveBeenCalled();
    await act(async () => fireEvent.press(screen.getByTestId('suggestion-accept-32')));
    expect(mockAccept).toHaveBeenCalledTimes(1);
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/mom/assist/[part]', params: { part: 'tasks', meeting: '12' } });
    mockConfirmed = false;
    await act(async () => fireEvent.press(screen.getByTestId('suggestion-drop-31')));
    expect(mockDrop).not.toHaveBeenCalled();
    mockConfirmed = true;
    await act(async () => fireEvent.press(screen.getByTestId('suggestion-drop-31')));
    expect(mockDrop).toHaveBeenCalledWith(expect.objectContaining({ id: 'u1_a' }), 31);
  });

  test('an empty list says so instead of drawing nothing', async () => {
    await show();
    expect(screen.getByTestId('activities-empty')).toBeTruthy();
  });

  test('New task floats as a labelled button that opens the task form, and moves into the bar on a short window', async () => {
    const view = await show();
    expect(screen.getByTestId('activities-add-todo-surface')).toBeTruthy();
    await act(async () => fireEvent.press(screen.getByTestId('activities-add-todo')));
    expect(screen.getByTestId('task-new-stub')).toBeTruthy();
    mockWindow.short = true;
    await view.rerender(<SafeAreaProvider initialMetrics={{ frame, insets }}><TasksScreen /></SafeAreaProvider>);
    expect(within(screen.getByTestId('app-bar')).getByTestId('activities-add-todo')).toBeTruthy();
  });
});

describe('Tugas on a landscape tablet (figcraft Tablet · Tugas)', () => {
  test('tasks list at 440 dp with the bar inside it; a task opens beside the list, and New task sits in the bar', async () => {
    mockWindow.split = true;
    mockMine = { activities: [activity(1, 'today'), activity(2, 'planned')], groups: [], meetings: [], truncated: false };
    await show();
    const list = screen.getByTestId('pane-list');
    expect(StyleSheet.flatten(list.props.style).width).toBe(440);
    expect(within(list).getByTestId('activities-add-todo')).toBeTruthy();
    expect(screen.getByTestId('tasks-pick')).toHaveTextContent('Choose a task to see it here.');
    await act(async () => fireEvent.press(screen.getByTestId('activity-open-1')));
    expect(screen.getByTestId('activity-panel')).toHaveTextContent('1');
    expect(screen.queryByTestId('activity-sheet')).toBeNull();
    expect(selected('activity-open-1')).toBe(true);
    expect(selected('activity-open-2')).toBe(false);
  });

  test('a project task opens beside the list on a tablet instead of pushing its screen', async () => {
    mockWindow.split = true;
    mockTasks.mine = { rows: [projectTask(70), projectTask(71)], total: 2 };
    await show();
    await act(async () => fireEvent.press(screen.getByTestId('task-open-70')));
    expect(screen.getByTestId('task-panel')).toHaveTextContent('70');
    expect(mockPush).not.toHaveBeenCalled();
    expect(selected('task-open-70')).toBe(true);
    expect(selected('task-open-71')).toBe(false);
  });

  test('switching account drops the task picked under the other account instead of acting on it with the new one', async () => {
    mockWindow.split = true;
    mockMine = { activities: [activity(1, 'today')], groups: [], meetings: [], truncated: false };
    const view = await show();
    await act(async () => fireEvent.press(screen.getByTestId('activity-open-1')));
    expect(screen.getByTestId('activity-panel')).toHaveTextContent('1');
    mockActiveId = 'u2_b';
    await view.rerender(<SafeAreaProvider initialMetrics={{ frame, insets }}><TasksScreen /></SafeAreaProvider>);
    expect(screen.queryByTestId('activity-panel')).toBeNull();
    expect(screen.getByTestId('tasks-pick')).toBeTruthy();
    expect(selected('activity-open-1')).toBe(false);
  });

  test('a phone keeps the task in a sheet', async () => {
    mockMine = { activities: [activity(1, 'today')], groups: [], meetings: [], truncated: false };
    await show();
    await act(async () => fireEvent.press(screen.getByTestId('activity-open-1')));
    expect(screen.getByTestId('activity-sheet')).toBeTruthy();
    expect(screen.queryByTestId('activity-panel')).toBeNull();
  });

  test('a ticket opens in place instead of pushing its screen', async () => {
    mockWindow.split = true;
    mockKv.set('tasks.mode.u1_a', 'tickets');
    mockPages.waiting = { rows: rows([ticket(1, 'blocked')]), next: null };
    mockRead.mockReturnValue(new Promise(() => undefined));
    await show();
    expect(screen.getByTestId('tickets-pick')).toBeTruthy();
    await act(async () => fireEvent.press(screen.getByTestId('tickets-row-1')));
    expect(mockPush).not.toHaveBeenCalled();
    expect(within(screen.getByTestId('pane-detail')).getByTestId('ticket-screen')).toBeTruthy();
    expect(selected('tickets-row-1')).toBe(true);
  });
});

describe('Tugas and Tiket capsule', () => {
  test('replaces the bar title, and the last mode is remembered per account', async () => {
    const view = await show();
    expect(screen.queryByTestId('app-bar-title')).toBeNull();
    expect(selected('tasks-mode-tasks')).toBe(true);
    await act(async () => fireEvent.press(screen.getByTestId('tasks-mode-tickets')));
    expect(mockKv.get('tasks.mode.u1_a')).toBe('tickets');
    await view.unmount();
    await show();
    expect(selected('tasks-mode-tickets')).toBe(true);
    expect(screen.getByTestId('tickets-scope')).toBeTruthy();
  });

  test('without the agents feature there is no Tiket choice and the bar keeps its title', async () => {
    mockAgents = false;
    mockKv.set('tasks.mode.u1_a', 'tickets');
    await show();
    expect(screen.queryByTestId('tasks-mode')).toBeNull();
    expect(screen.getByTestId('app-bar-title')).toBeTruthy();
    expect(screen.getByTestId('tasks-whose')).toBeTruthy();
  });

  test('signing out forgets the remembered mode', async () => {
    const { setTasksMode, tasksMode } = require('../src/features/tasks/mode') as typeof import('../src/features/tasks/mode');
    setTasksMode('u1_a', 'tickets');
    mockForgotten.forEach((listener) => listener('u1_a'));
    expect(mockKv.has('tasks.mode.u1_a')).toBe(false);
    expect(tasksMode('u1_a')).toBe('tasks');
  });

  test('the remembered mode is read from storage once per account, not on every render', async () => {
    mockKv.set('tasks.mode.u1_a', 'tickets');
    const { tasksMode } = require('../src/features/tasks/mode') as typeof import('../src/features/tasks/mode');
    const kv = require('expo-sqlite/kv-store') as { getItemSync: (key: string) => string | null };
    const read = jest.spyOn(kv, 'getItemSync');
    tasksMode('u9_z');
    tasksMode('u9_z');
    tasksMode('u9_z');
    expect(read.mock.calls.filter(([key]) => key === 'tasks.mode.u9_z')).toHaveLength(1);
    read.mockRestore();
  });

  test('the Tickets entry in Chat lands on the Tiket mode through the route', async () => {
    mockParams = { mode: 'tickets' };
    await show();
    expect(mockKv.get('tasks.mode.u1_a')).toBe('tickets');
    expect(mockSetParams).toHaveBeenCalledWith({ mode: undefined });
  });
});

describe('Tiket mode', () => {
  beforeEach(() => mockKv.set('tasks.mode.u1_a', 'tickets'));

  test('opens on Waiting on you when something waits, else on Mine', async () => {
    mockPages.waiting = { rows: rows([ticket(1, 'blocked')]), next: null };
    const view = await show();
    expect(selected('tickets-scope-waiting')).toBe(true);
    mockPages.waiting = { rows: rows([]), next: null };
    await view.rerender(<SafeAreaProvider initialMetrics={{ frame, insets }}><TasksScreen /></SafeAreaProvider>);
    expect(selected('tickets-scope-mine')).toBe(true);
  });

  test('switches segment, and sections run waiting first, then in progress, draft and closed', async () => {
    mockPages.waiting = { rows: rows([ticket(1, 'blocked')]), next: null };
    mockPages.threads = { rows: rows([ticket(2, 'done'), ticket(3, 'progress'), ticket(4, 'blocked'), ticket(5, 'draft')]), next: null };
    await show();
    await act(async () => fireEvent.press(screen.getByTestId('tickets-scope-threads')));
    const order = screen.getAllByTestId(/tickets-section-/).map((node) => node.props.testID);
    expect(order).toEqual(['tickets-section-blocked', 'tickets-section-progress', 'tickets-section-draft', 'tickets-section-closed']);
    expect(screen.getByTestId('tickets-row-4')).toHaveTextContent('TK-4', { exact: false });
  });

  test('a row says its status in words with a glyph, the requester and conversation, and its last step', async () => {
    mockPages.waiting = { rows: rows([ticket(1, 'blocked')]), next: null };
    await show();
    const row = screen.getByTestId('tickets-row-1');
    expect(within(row).getByTestId('ticket-state-blocked')).toBeTruthy();
    expect(row.props.accessibilityLabel).toMatch(/TK-1.*Ticket 1.*Waiting for a decision.*Ani · Gudang.*step of 1/);
    await fireEvent.press(row);
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/ticket/[id]', params: { id: '1' } });
  });

  test('loads the next page at the end of the list and keeps the rows it has', async () => {
    mockPages.waiting = { rows: rows([ticket(1, 'blocked')]), next: 1 };
    mockTicketPage.mockResolvedValueOnce({ rows: [rowFrom(ticket(2, 'blocked'))], next: null });
    await show();
    await act(async () => fireEvent(screen.getByTestId('tickets-list'), 'endReached'));
    expect(mockTicketPage).toHaveBeenCalledWith(expect.objectContaining({ id: 'u1_a' }), 'waiting', 1);
    expect(screen.getByTestId('tickets-row-1')).toBeTruthy();
    expect(screen.getByTestId('tickets-row-2')).toBeTruthy();
  });

  test('an empty segment says what a ticket is and never promises one for a small chat', async () => {
    mockPages.waiting = { rows: rows([]), next: null };
    mockPages.mine = { rows: rows([]), next: null };
    await show();
    const empty = screen.getByTestId('tickets-empty');
    expect(empty).toHaveTextContent('long work', { exact: false });
    expect(empty).toHaveTextContent('Small chats do not open a ticket', { exact: false });
  });

  test('a failed first load shows the error with Try again', async () => {
    mockErrors.waiting = new Error('server');
    mockPages.mine = undefined;
    mockErrors.mine = new Error('server');
    await show();
    expect(screen.getByTestId('tickets-error')).toBeTruthy();
    await fireEvent.press(screen.getByText('Try again'));
    expect(mockRefresh).toHaveBeenCalled();
  });

  test('search matches number and title, and filter keeps one status', async () => {
    mockPages.waiting = { rows: rows([ticket(1, 'blocked'), ticket(2, 'blocked', { name: 'Stok opname' })]), next: null };
    await show();
    await fireEvent.changeText(screen.getByTestId('tickets-search'), '2');
    expect(screen.queryByTestId('tickets-row-1')).toBeNull();
    expect(screen.getByTestId('tickets-row-2')).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId('tickets-search'), 'opname');
    expect(screen.getByTestId('tickets-row-2')).toBeTruthy();
  });

  test('a live notice patches the row in place, and a ticket the reader lost goes away with a notice', async () => {
    mockPages.waiting = { rows: rows([ticket(1, 'blocked')]), next: null };
    await show();
    const fresh = { ...jest.requireActual('../src/features/chat/tickets').ticketFrom({ ...ticket(1, 'progress'), checkpoints: [] }) };
    mockRead.mockResolvedValueOnce({ ticket: fresh });
    await act(async () => mockNoticeListeners.forEach((listener) => listener({ ticketId: 1 })));
    expect(mockRead).toHaveBeenCalledWith('u1_a', 1);
    const waitingPatch = mockUpdate.mock.calls.find(([key]) => key === 'u1_a:tickets.list.waiting')?.[1] as (page: Page) => Page;
    expect(waitingPatch({ rows: rows([ticket(1, 'blocked')]), next: null }).rows).toEqual([]);
    const minePatch = mockUpdate.mock.calls.find(([key]) => key === 'u1_a:tickets.list.mine')?.[1] as (page: Page) => Page;
    expect(minePatch({ rows: rows([ticket(1, 'blocked')]), next: null }).rows[0]).toMatchObject({ id: 1, state: 'progress' });
    mockUpdate.mockClear();
    mockRead.mockResolvedValueOnce({ gone: true });
    await act(async () => mockNoticeListeners.forEach((listener) => listener({ ticketId: 1 })));
    const drop = mockUpdate.mock.calls.find(([key]) => key === 'u1_a:tickets.list.waiting')?.[1] as (page: Page) => Page;
    expect(drop({ rows: rows([ticket(1, 'blocked')]), next: null }).rows).toEqual([]);
    expect(mockNotice).toHaveBeenCalledWith('TK-1 is no longer visible to you');
  });
});

describe('waiting tickets for the badge', () => {
  test('reads nothing for an account outside the team, and says when there are more pages', async () => {
    const { renderHook } = require('@testing-library/react-native') as typeof import('@testing-library/react-native');
    const access = require('../src/auth/useAccess') as { useCan: (capability: string) => boolean };
    const { useWaitingTickets } = require('../src/features/tasks/TicketsPane') as typeof import('../src/features/tasks/TicketsPane');
    mockPages.waiting = { rows: rows([ticket(1, 'blocked')]), next: 1 };
    const can = jest.spyOn(access, 'useCan').mockReturnValue(false);
    const portal = await renderHook(() => useWaitingTickets());
    expect(portal.result.current).toEqual({ count: 0, more: false });
    can.mockReturnValue(true);
    const team = await renderHook(() => useWaitingTickets());
    expect(team.result.current).toEqual({ count: 1, more: true });
    can.mockRestore();
  });
});

describe('ticket rows', () => {
  const rows = [ticket(1, 'done'), ticket(2, 'blocked', { agent: 'Ari' }), ticket(3, 'progress', { thread: 'Sales' })].map((raw) => rowFrom(raw)!);

  test('filters by status, conversation and agent', () => {
    expect(rows.filter((row) => matches(row, '', { ...noFilter, state: 'closed' })).map((row) => row.id)).toEqual([1]);
    expect(rows.filter((row) => matches(row, '', { ...noFilter, thread: 'Sales' })).map((row) => row.id)).toEqual([3]);
    expect(rows.filter((row) => matches(row, '', { ...noFilter, agent: 'Ari' })).map((row) => row.id)).toEqual([2]);
  });

  test('sorts each section newest first and leaves out empty sections', () => {
    const sections = ticketSections([...rows, rowFrom(ticket(4, 'blocked'))!], '', noFilter);
    expect(sections.map((section) => [section.key, section.data.map((row) => row.id)])).toEqual([
      ['blocked', [4, 2]],
      ['progress', [3]],
      ['closed', [1]],
    ]);
  });
});
