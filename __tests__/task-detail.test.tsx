import { act, fireEvent, render, screen } from '@testing-library/react-native';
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
jest.mock('react-native-keyboard-controller', () => {
  const { View } = require('react-native');
  return { KeyboardAvoidingView: View, useKeyboardState: (pick: (state: { isVisible: boolean; height: number }) => unknown) => pick({ isVisible: false, height: 0 }) };
});
jest.mock('expo-sqlite/kv-store', () => ({ getItemSync: () => null, setItemSync: () => undefined, removeItemSync: () => undefined, getAllKeysSync: () => [] }));
const mockPush = jest.fn();
const mockBack = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, navigate: jest.fn(), back: mockBack, canGoBack: () => true, replace: jest.fn() }),
  useLocalSearchParams: () => ({ id: '4026' }),
  useFocusEffect: () => undefined,
}));
jest.mock('expo-linking', () => ({ openURL: jest.fn() }));
let mockActiveId = 'u887_a';
jest.mock('../src/auth/session', () => ({
  useSession: () => ({ active: { id: mockActiveId, name: 'Rizky', userId: 887, partnerId: 7, origin: 'https://lab0.test' } }),
  onAccountForgotten: () => () => undefined,
  accountKnown: () => true,
}));
jest.mock('../src/auth/useAccess', () => ({ useCan: () => true }));
const mockData: Record<string, unknown> = {};
const mockErrors: Record<string, unknown> = {};
const mockRefresh = jest.fn(async () => undefined);
jest.mock('../src/api/resource', () => ({
  useResource: (path: string | null) => ({ data: path ? mockData[path] : undefined, error: path ? mockErrors[path] : undefined, loading: false, refresh: mockRefresh }),
}));
const mockFinish = jest.fn();
const mockReopen = jest.fn();
const mockMove = jest.fn();
jest.mock('../src/features/tasks/project', () => ({
  ...jest.requireActual('../src/features/tasks/project'),
  finish: (...args: unknown[]) => mockFinish(...args),
  reopen: (...args: unknown[]) => mockReopen(...args),
  moveTo: (...args: unknown[]) => mockMove(...args),
}));
const mockPost = jest.fn();
jest.mock('../src/features/records/api', () => ({ messages: jest.fn(), postNote: (...args: unknown[]) => mockPost(...args) }));

require('../src/i18n');
const { TaskScreen, TaskDetail } = require('../src/features/tasks/TaskDetail') as typeof import('../src/features/tasks/TaskDetail');

const detail = (over: Record<string, unknown> = {}) => ({
  id: 4026,
  name: 'Analyse run KAI-3591',
  projectId: 4,
  projectName: 'IT Internal',
  stageId: 9,
  stageName: 'To Do',
  userIds: [887],
  userNames: ['Rizky'],
  deadline: '',
  reminder: '',
  priority: 3,
  state: '01_in_progress',
  description: 'Check the failed run',
  personalStageId: null,
  personalStageName: '',
  createdBy: 'Administrator',
  ...over,
});

const frame = { x: 0, y: 0, width: 360, height: 800 };
const insets = { top: 24, right: 0, bottom: 24, left: 0 };
const show = (node = <TaskScreen />) => render(<SafeAreaProvider initialMetrics={{ frame, insets }}>{node}</SafeAreaProvider>);

beforeEach(() => {
  for (const key of Object.keys(mockData)) delete mockData[key];
  for (const key of Object.keys(mockErrors)) delete mockErrors[key];
  mockActiveId = 'u887_a';
  mockData['tasks.detail.4026'] = detail();
  mockData['tasks.comments.4026'] = [
    { id: 2, body: '<p>Second</p>', date: '2026-12-14 03:00:00', author_id: [5, 'Sari Rahayu'], message_type: 'comment', subtype_id: false, attachment_ids: [] },
    { id: 1, body: '', date: '2026-12-13 03:00:00', author_id: [5, 'Sari Rahayu'], message_type: 'notification', subtype_id: [1, 'Stage changed'], attachment_ids: [] },
  ];
  [mockFinish, mockReopen, mockMove, mockPost, mockPush, mockBack].forEach((mock) => mock.mockReset());
  mockRefresh.mockClear();
});

describe('task detail (figcraft Tugas · Detail)', () => {
  test('shows name, urgency, assignees, due, project, stage, description and the comments that have text', async () => {
    await show();
    expect(screen.getByTestId('task-name')).toHaveTextContent('Analyse run KAI-3591');
    expect(screen.getByText('Critical')).toBeTruthy();
    const facts = screen.getByTestId('task-facts');
    for (const text of ['Rizky', 'No due date', 'IT Internal', 'Administrator', 'To Do']) expect(facts).toHaveTextContent(text, { exact: false });
    expect(screen.getByTestId('task-description')).toHaveTextContent('Check the failed run', { exact: false });
    expect(screen.getByTestId('task-comment-2')).toHaveTextContent('Second', { exact: false });
    expect(screen.queryByTestId('task-comment-1')).toBeNull();
  });

  test('Mark done closes the task on the server and refreshes; Reopen undoes it; a refusal is said on the screen', async () => {
    mockFinish.mockResolvedValueOnce(true);
    await show();
    await act(async () => fireEvent.press(screen.getByTestId('task-finish')));
    expect(mockFinish).toHaveBeenCalledWith(expect.objectContaining({ id: 'u887_a' }), 4026);
    expect(mockRefresh).toHaveBeenCalled();
    mockData['tasks.detail.4026'] = detail({ state: '1_done' });
    mockReopen.mockRejectedValueOnce(Object.assign(new Error('forbidden'), { code: 'forbidden' }));
    await show();
    expect(screen.getAllByTestId('task-finish').at(-1)).toHaveTextContent('Reopen');
    await act(async () => fireEvent.press(screen.getAllByTestId('task-finish').at(-1)!));
    expect(mockReopen).toHaveBeenCalledWith(expect.objectContaining({ id: 'u887_a' }), 4026);
    expect(screen.getByTestId('task-error')).toBeTruthy();
  });

  test('the stage row lists the project stages and moves the task; picking the current one sends nothing', async () => {
    mockData['tasks.stages.4'] = [
      { id: 9, name: 'To Do', fold: false },
      { id: 106, name: 'Review PIC', fold: false },
    ];
    mockMove.mockResolvedValue(true);
    await show();
    await act(async () => fireEvent.press(screen.getByTestId('task-stage')));
    await act(async () => fireEvent.press(screen.getByTestId('task-stage-9')));
    expect(mockMove).not.toHaveBeenCalled();
    await act(async () => fireEvent.press(screen.getByTestId('task-stage')));
    await act(async () => fireEvent.press(screen.getByTestId('task-stage-106')));
    expect(mockMove).toHaveBeenCalledWith(expect.objectContaining({ id: 'u887_a' }), expect.objectContaining({ id: 4026, projectId: 4 }), 106);
  });

  test('a comment posts to the task as a message to its followers and clears the field; Send replaces Done while typing', async () => {
    mockPost.mockResolvedValueOnce(9);
    await show();
    await act(async () => fireEvent.changeText(screen.getByTestId('task-comment-input'), ' Uploaded the log '));
    expect(screen.queryByTestId('task-finish')).toBeNull();
    await act(async () => fireEvent.press(screen.getByTestId('task-comment-send')));
    expect(mockPost).toHaveBeenCalledWith(expect.objectContaining({ id: 'u887_a' }), 'project.task', 4026, 'Uploaded the log', false);
    expect(screen.getByTestId('task-comment-input').props.value).toBe('');
  });

  test('no comments says so, and a task the reader lost says it is gone instead of a blank screen', async () => {
    mockData['tasks.comments.4026'] = [];
    await show();
    expect(screen.getByTestId('task-comments-empty')).toBeTruthy();
    delete mockData['tasks.detail.4026'];
    mockErrors['tasks.detail.4026'] = Object.assign(new Error('not_found'), { code: 'not_found' });
    await show();
    expect(screen.getByTestId('task-gone-empty')).toBeTruthy();
  });

  test('a failed load offers Try again', async () => {
    delete mockData['tasks.detail.4026'];
    mockErrors['tasks.detail.4026'] = Object.assign(new Error('network'), { code: 'network' });
    await show();
    await act(async () => fireEvent.press(screen.getByText('Try again')));
    expect(mockRefresh).toHaveBeenCalled();
  });

  test('switching account while the screen is open goes back instead of reading the other account', async () => {
    const view = await show();
    mockActiveId = 'u2_b';
    await view.rerender(<SafeAreaProvider initialMetrics={{ frame, insets }}><TaskScreen /></SafeAreaProvider>);
    expect(mockBack).toHaveBeenCalled();
    expect(screen.queryByTestId('task-screen-4026')).toBeNull();
  });

  test('beside the list it closes with its own button', async () => {
    const close = jest.fn();
    await show(<TaskDetail id={4026} inline onClose={close} />);
    fireEvent.press(screen.getByTestId('task-close'));
    expect(close).toHaveBeenCalled();
  });
});
