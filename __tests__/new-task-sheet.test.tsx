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
jest.mock('../src/ui/Sheet', () => {
  const { View, Pressable, Text } = jest.requireActual('react-native');
  return {
    Sheet: ({ children, testID }: { children: unknown; testID?: string }) => <View testID={testID}>{children as never}</View>,
    SheetItem: ({ label, detail, onPress, testID }: { label: string; detail?: string; onPress: () => void; testID?: string }) => (
      <Pressable onPress={onPress} testID={testID}>
        <Text>{label}</Text>
        {detail ? <Text>{detail}</Text> : null}
      </Pressable>
    ),
  };
});
const mockCreate = jest.fn();
const mockProjects = jest.fn();
jest.mock('../src/features/tasks/project', () => ({
  ...jest.requireActual('../src/features/tasks/project'),
  createTask: (...args: unknown[]) => mockCreate(...args),
  projects: (...args: unknown[]) => mockProjects(...args),
}));
const mockPeople = jest.fn();
jest.mock('../src/features/activity/odoo', () => ({ ...jest.requireActual('../src/features/activity/odoo'), people: (...args: unknown[]) => mockPeople(...args) }));

require('../src/i18n');
const { NewTaskSheet } = require('../src/features/tasks/NewTaskSheet') as typeof import('../src/features/tasks/NewTaskSheet');
const { isoDay } = jest.requireActual('../src/features/activity/odoo') as typeof import('../src/features/activity/odoo');

const frame = { x: 0, y: 0, width: 360, height: 800 };
const insets = { top: 24, right: 0, bottom: 24, left: 0 };
const onSaved = jest.fn();
const show = () => render(<SafeAreaProvider initialMetrics={{ frame, insets }}><NewTaskSheet onClose={jest.fn()} onSaved={onSaved} /></SafeAreaProvider>);
const tomorrow = () => {
  const day = new Date();
  day.setDate(day.getDate() + 1);
  return isoDay(day);
};

beforeEach(() => {
  [mockCreate, mockProjects, mockPeople, onSaved].forEach((mock) => mock.mockReset());
  mockProjects.mockResolvedValue([{ id: 4, name: 'IT Internal' }]);
  mockPeople.mockResolvedValue([{ id: 12, name: 'Sari' }]);
});

describe('New task (figcraft Tugas · Buat)', () => {
  test('a personal task is the default, hides assignee and urgency, and saves for me with tomorrow as its due date', async () => {
    mockCreate.mockResolvedValueOnce(null);
    await show();
    expect(screen.queryByTestId('task-new-assignee')).toBeNull();
    expect(screen.queryByTestId('task-new-urgency')).toBeNull();
    await act(async () => fireEvent.changeText(screen.getByTestId('task-new-name'), 'Weekly report'));
    await act(async () => fireEvent.press(screen.getByTestId('task-new-save')));
    expect(mockCreate).toHaveBeenCalledWith(expect.objectContaining({ id: 'u887_a' }), { name: 'Weekly report', note: '', deadline: tomorrow(), projectId: null, userId: 887, priority: 0 });
    expect(onSaved).toHaveBeenCalled();
  });

  test('picking a project opens assignee and urgency, and saves them with the project', async () => {
    mockCreate.mockResolvedValueOnce(900);
    await show();
    await act(async () => fireEvent.changeText(screen.getByTestId('task-new-name'), 'Recount'));
    await act(async () => fireEvent.press(screen.getByTestId('task-new-project')));
    await act(async () => new Promise((done) => setTimeout(done, 300)));
    await act(async () => fireEvent.press(screen.getByTestId('task-new-project-4')));
    await act(async () => fireEvent.press(screen.getByTestId('task-new-assignee')));
    await act(async () => new Promise((done) => setTimeout(done, 300)));
    await act(async () => fireEvent.press(screen.getByTestId('task-new-assignee-12')));
    await act(async () => fireEvent.press(screen.getByTestId('task-new-urgency-2')));
    await act(async () => fireEvent.press(screen.getByTestId('task-new-due-today')));
    await act(async () => fireEvent.press(screen.getByTestId('task-new-save')));
    expect(mockCreate).toHaveBeenCalledWith(expect.anything(), { name: 'Recount', note: '', deadline: isoDay(new Date()), projectId: 4, userId: 12, priority: 2 });
  });

  test('an empty title is refused before the server is asked, and a server refusal stays on the form', async () => {
    await show();
    await act(async () => fireEvent.press(screen.getByTestId('task-new-save')));
    expect(mockCreate).not.toHaveBeenCalled();
    expect(screen.getByTestId('task-new-error')).toHaveTextContent('Give the task a title');
    mockCreate.mockRejectedValueOnce(Object.assign(new Error('forbidden'), { code: 'forbidden' }));
    await act(async () => fireEvent.changeText(screen.getByTestId('task-new-name'), 'Recount'));
    await act(async () => fireEvent.press(screen.getByTestId('task-new-save')));
    expect(onSaved).not.toHaveBeenCalled();
    expect(screen.getByTestId('task-new-error')).not.toHaveTextContent('Give the task a title');
  });
});
