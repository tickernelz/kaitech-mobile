import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { measureRendered } from './fixtures/measure';
import { colorsFor } from '../src/theme/tokens';
import { SafeAreaProvider } from 'react-native-safe-area-context';

const mockPush = jest.fn();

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

const phone = 412;
const metrics = { frame: { x: 0, y: 0, width: phone, height: 917 }, insets: { top: 24, left: 0, right: 0, bottom: 16 } };

async function searched() {
  const view = await render(
    <SafeAreaProvider initialMetrics={metrics}>
      <SearchScreen />
    </SafeAreaProvider>,
  );
  await fireEvent.changeText(screen.getByTestId('search-input'), 'stok selisih');
  await screen.findByTestId('search-hit-chat-1', undefined, { timeout: 2000 });
  return measureRendered(view.toJSON(), phone);
}

describe('Search as the design draws it', () => {
  it('draws the search capsule as the Cari frame: 52 dp on spine, back and clear 48 inside, 8 and 12 dp from the edges', async () => {
    const box = await searched();
    expect([box['search-bar'].top, box['search-bar'].height]).toEqual([24, 60]);
    expect([box['header-back'].left, box['header-back'].top, box['header-back'].width]).toEqual([8, 28, 48]);
    expect([box['search-clear'].right, box['search-clear'].width]).toEqual([12, 48]);
  });

  it('groups hits in a 380 dp card with 378 x 67 dp rows inside a 1 dp stroke, a 1 dp rule between rows, and an All link in the section head', async () => {
    const box = await searched();
    const first = box['search-segment-chat-1'];
    const row = box['search-hit-chat-1'];
    expect([first.left, first.width]).toEqual([16, 380]);
    expect([row.width, row.height]).toEqual([378, 67]);
    expect(first.height).toBe(1 + 67 + 1);
    expect(screen.getByTestId('search-more-chat')).toHaveTextContent('All 8');
    expect(screen.queryByTestId('search-hit-more-chat')).toBeNull();
  });

  it('marks an overdue task with the danger flag tile and leaves other tasks on the select tile', async () => {
    await searched();
    const colors = colorsFor('light');
    const well = (testID: string, icon: string) => {
      let node = within(screen.getByTestId(testID)).getByTestId(icon, { includeHiddenElements: true }).parent;
      while (node && !StyleSheet.flatten(node.props.style)?.backgroundColor) node = node.parent;
      return StyleSheet.flatten(node?.props.style).backgroundColor;
    };
    expect(well('search-hit-task-5', 'icon-flag')).toBe(colors.dangerBand);
    expect(well('search-hit-task-6', 'icon-task')).toBe(colors.select);
  });
});
