import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

let mockStarred = 0;
const mockPush = jest.fn();
const mockNavigate = jest.fn();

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
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush, navigate: mockNavigate, back: jest.fn() }), useLocalSearchParams: () => ({}), useFocusEffect: () => undefined }));
jest.mock('../src/auth/session', () => ({ useSession: () => ({ active: { id: 'u1_a', origin: 'https://lab0.test', db: 'lab0', userId: 1, partnerId: 3, name: 'Saya', login: 'saya@example.com' } }), onAccountForgotten: () => undefined, accountKnown: () => true }));
jest.mock('../src/features/activity/useActivityOverview', () => ({ useActivityOverview: () => ({ data: undefined, loading: false, error: undefined, refresh: jest.fn() }) }));
jest.mock('../src/features/discovery/api', () => ({ search: jest.fn(async () => ({ chat: [], discovery: [], mom: [] })) }));
jest.mock('../src/features/discovery/store', () => ({ useLastProgramme: () => null, rememberProgramme: jest.fn(), openConversation: jest.fn() }));
jest.mock('../src/features/search/people', () => ({ searchDirectory: jest.fn(async () => ({ people: [], channels: [] })), joinChannel: jest.fn(), preview: () => '' }));
jest.mock('../src/features/chat/chat', () => ({ useChat: (pick: (state: { conversations: unknown[]; starred: number }) => unknown) => pick({ conversations: [], starred: mockStarred }) }));
jest.mock('../src/features/chat/ui/Avatar', () => ({ Avatar: () => null }));
jest.mock('../src/ui/RowActions', () => ({ RowActions: ({ children }: { children: (bind: object) => unknown }) => children({}) }));
jest.mock('../src/features/chat/ui/thread/ListSheets', () => {
  const { Text } = require('react-native');
  const { createElement } = require('react');
  return {
    StarredSheet: ({ onOpen }: { onOpen: (message: { id: number; channelId: number }) => void }) =>
      createElement(Text, { testID: 'starred-sheet', onPress: () => onOpen({ id: 41, channelId: 7 }) }, 'starred'),
  };
});

require('../src/i18n');
const { SearchScreen } = require('../src/features/search/SearchScreen') as typeof import('../src/features/search/SearchScreen');

const metrics = { frame: { x: 0, y: 0, width: 411, height: 914 }, insets: { top: 24, left: 0, right: 0, bottom: 16 } };

async function show() {
  await render(
    <SafeAreaProvider initialMetrics={metrics}>
      <SearchScreen />
    </SafeAreaProvider>,
  );
}

beforeEach(() => {
  mockPush.mockClear();
  mockNavigate.mockClear();
});

describe('Starred messages from Search', () => {
  it('offer a Starred row while the box is empty, open the starred sheet, and go to the message picked there', async () => {
    mockStarred = 4;
    await show();
    const row = screen.getByTestId('search-starred-open');
    expect(row).toHaveTextContent('4', { exact: false });
    await fireEvent.press(row);
    await act(async () => fireEvent.press(screen.getByTestId('starred-sheet')));
    expect(mockNavigate).toHaveBeenCalledWith({ pathname: '/', params: { channel: '7', message: '41' } });
    expect(mockPush).not.toHaveBeenCalled();
  });

  it('leave the row out when nothing is starred', async () => {
    mockStarred = 0;
    await show();
    expect(screen.queryByTestId('search-starred-open')).toBeNull();
  });
});
