import { fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

const mockPush = jest.fn();
const mockSearchFiles = jest.fn();
const mockTeam = { value: true };
jest.mock('../src/features/files/api', () => ({ ...jest.requireActual('../src/features/files/api'), searchFiles: (...args: unknown[]) => mockSearchFiles(...args) }));
jest.mock('../src/auth/useAccess', () => ({ useCan: () => mockTeam.value }));
jest.mock('react-native-worklets', () => ({ scheduleOnRN: (fn: (...args: unknown[]) => void, ...args: unknown[]) => fn(...args) }));
jest.mock('react-native-reanimated', () => {
  const { View: Plain } = require('react-native');
  const chain = (): unknown => new Proxy(() => undefined, { get: () => chain(), apply: () => chain() });
  return {
    __esModule: true,
    default: { View: Plain, Text: require('react-native').Text },
    Easing: chain(),
    useSharedValue: (initial: unknown) => ({ get: () => initial, set: () => undefined }),
    useAnimatedStyle: (style: () => object) => style(),
    useReducedMotion: () => true,
    FadeIn: chain(),
    withSpring: (value: unknown) => value,
    withTiming: (value: unknown) => value,
    defineAnimation: (value: unknown) => value,
  };
});
jest.mock('expo-sqlite/kv-store', () => ({ __esModule: true, default: { getItemSync: () => null, setItemSync: () => undefined, removeItemSync: () => undefined }, getItemSync: () => null, setItemSync: () => undefined, removeItemSync: () => undefined }));
jest.mock('expo-network', () => require('./fixtures/network').expoNetwork);
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush, navigate: jest.fn(), back: jest.fn() }), useLocalSearchParams: () => ({}), useFocusEffect: () => undefined }));
jest.mock('../src/auth/session', () => ({ useSession: () => ({ active: { id: 'u1_a', origin: 'https://lab0.test', db: 'lab0', userId: 1, partnerId: 3, name: 'Saya', login: 'saya@example.com' } }), onAccountForgotten: () => undefined, accountKnown: () => true }));
jest.mock('../src/features/activity/useActivityOverview', () => ({
  useActivityOverview: () => ({
    data: {
      activities: [
        { id: 5, summary: 'Konfirmasi stok selisih', typeName: 'To-Do', resName: 'Gudang', note: '', state: 'overdue' },
        { id: 6, summary: 'Cek stok selisih', typeName: 'To-Do', resName: 'Gudang', note: '', state: 'today' },
      ],
    },
    loading: false,
    error: undefined,
    refresh: jest.fn(),
  }),
}));
jest.mock('../src/features/discovery/api', () => ({
  search: jest.fn(async () => ({
    chat: [1, 2, 3, 4, 5, 6, 7, 8].map((id) => ({ message_id: id, channel_id: 30 + id, channel_name: `Tim ${id}`, author: 'Budi', text: 'Stok selisih' })),
    discovery: [],
    mom: [],
  })),
}));
jest.mock('../src/features/discovery/store', () => ({ useLastProgramme: () => null, rememberProgramme: jest.fn(), openConversation: jest.fn() }));
jest.mock('../src/features/search/people', () => ({ ...jest.requireActual('../src/features/search/people'), searchDirectory: jest.fn(async () => ({ people: [], channels: [] })), joinChannel: jest.fn() }));
jest.mock('../src/features/chat/chat', () => ({ useChat: (pick: (state: { conversations: unknown[]; starred: number }) => unknown) => pick({ conversations: [], starred: 0 }) }));

jest.mock('../src/features/chat/ui/Avatar', () => {
  const { createElement } = require('react');
  const { View } = require('react-native');
  return { Avatar: ({ size }: { size: number }) => createElement(View, { style: { width: size, height: size } }) };
});
jest.mock('../src/ui/RowActions', () => ({ RowActions: ({ children }: { children: (bind: object) => unknown }) => children({}) }));
jest.mock('../src/features/chat/ui/thread/ListSheets', () => ({ StarredSheet: () => null }));

require('../src/i18n');
const { fileFrom } = jest.requireActual('../src/features/files/api') as typeof import('../src/features/files/api');
const { SearchScreen } = require('../src/features/search/SearchScreen') as typeof import('../src/features/search/SearchScreen');

const metrics = { frame: { x: 0, y: 0, width: 412, height: 917 }, insets: { top: 24, left: 0, right: 0, bottom: 16 } };
const shared = fileFrom({ id: 8, name: 'Opname-Oktober.pdf', mimetype: 'application/pdf', size: 10, space: 'shared', place: { kind: 'chat' } });
const team = fileFrom({ id: 9, name: 'Opname-November.pdf', mimetype: 'application/pdf', size: 10, space: 'project', place: { kind: 'task', id: 81, name: 'Opname' }, project: { id: 5, name: 'Gudang Contoh' } });

beforeEach(() => {
  mockPush.mockReset();
  mockSearchFiles.mockReset();
  mockTeam.value = true;
});

async function typed(words: string) {
  await render(
    <SafeAreaProvider initialMetrics={metrics}>
      <SearchScreen />
    </SafeAreaProvider>,
  );
  await fireEvent.changeText(screen.getByTestId('search-input'), words);
  await screen.findByTestId('search-hit-chat-1', undefined, { timeout: 2000 });
}

describe('Files in search', () => {
  it('lists matching files under their own filter and opens the Files screen on that file', async () => {
    mockSearchFiles.mockResolvedValue([shared, team]);
    await typed('opname');
    expect(mockSearchFiles).toHaveBeenCalledWith(expect.objectContaining({ id: 'u1_a' }), 'opname');
    await fireEvent.press(screen.getByTestId('search-filter-files'));
    expect(screen.getByText('File · shared with me')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('search-hit-file-8'));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/files', params: { q: 'Opname-Oktober.pdf', space: 'shared' } });
    await fireEvent.press(screen.getByTestId('search-hit-file-9'));
    expect(mockPush).toHaveBeenLastCalledWith({ pathname: '/files', params: { q: 'Opname-November.pdf', space: 'project', project: '5', projectName: 'Gudang Contoh' } });
  });

  it('shows the other results while the file search is still running, then adds the files', async () => {
    let land: (files: unknown[]) => void = () => undefined;
    mockSearchFiles.mockReturnValue(new Promise((resolve) => (land = resolve)));
    await typed('opname');
    expect(screen.getByTestId('search-hit-chat-1')).toBeTruthy();
    expect(screen.queryByTestId('search-hit-file-8')).toBeNull();
    land([shared]);
    expect(await screen.findByTestId('search-hit-file-8')).toBeTruthy();
  });

  it('keeps the other results when the file search fails', async () => {
    mockSearchFiles.mockRejectedValue(new Error('server'));
    await typed('opname');
    expect(screen.getByTestId('search-hit-chat-1')).toBeTruthy();
    expect(screen.queryByTestId('search-filter-files')).toBeTruthy();
    expect(screen.queryByTestId('search-hit-file-8')).toBeNull();
  });

  it('has no Files filter for a client account and never asks for files', async () => {
    mockTeam.value = false;
    await typed('opname');
    expect(screen.queryByTestId('search-filter-files')).toBeNull();
    expect(mockSearchFiles).not.toHaveBeenCalled();
  });
});
