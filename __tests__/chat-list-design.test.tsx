import { fireEvent, render, screen, within } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StyleSheet } from 'react-native';
import type { Conversation } from '../src/features/chat/types';
import { colorsFor } from '../src/theme/tokens';

let mockState: Record<string, unknown> = {};
const mockListeners = new Set<() => void>();
const mockWindow = 'compact';
let mockTeam = true;
let mockProgrammes: unknown[] = [];

jest.mock('react-native-worklets', () => ({ scheduleOnRN: (fn: (...args: unknown[]) => void, ...args: unknown[]) => fn(...args) }));
jest.mock('react-native-reanimated', () => {
  const { View: Plain } = require('react-native');
  const chain = (): unknown => new Proxy(() => undefined, { get: () => chain(), apply: () => chain() });
  return {
    __esModule: true,
    default: { View: Plain, Text: require('react-native').Text },
    Easing: chain(),
    useSharedValue: (initial: unknown) => {
      const kept = require('react').useRef(null);
      if (!kept.current) {
        let value = initial;
        kept.current = { get: () => value, set: (next: unknown) => (value = next) };
      }
      return kept.current;
    },
    useAnimatedStyle: (style: () => object) => style(),
    useReducedMotion: () => true,
    FadeIn: chain(),
    withSpring: (value: unknown) => value,
    withTiming: (value: unknown) => value,
    interpolateColor: (_: number, __: number[], colors: string[]) => colors[1],
  };
});
jest.mock('expo-router/ui', () => ({
  Tabs: ({ children }: { children: unknown }) => children,
  TabList: () => null,
  TabTrigger: () => null,
  TabSlot: () => null,
  defaultTabsSlotRender: () => null,
  useTabTrigger: ({ name }: { name: string }) => ({ trigger: { isFocused: name === 'index' }, switchTab: () => undefined }),
}));
jest.mock('expo-haptics', () => ({ selectionAsync: async () => undefined, performAndroidHapticsAsync: async () => undefined, AndroidHaptics: { Virtual_Key: 'virtual-key' } }));
jest.mock('react-native-keyboard-controller', () => ({ useKeyboardState: (pick: (state: { isVisible: boolean; height: number }) => unknown) => pick({ isVisible: false, height: 0 }) }));
jest.mock('expo-sqlite/kv-store', () => ({ getItemSync: () => null, setItemSync: () => undefined, removeItemSync: () => undefined }));
jest.mock('../src/features/activity/useActivityOverview', () => ({ useLateActivities: () => 0 }));
jest.mock('../src/features/tasks/TicketsPane', () => ({ useWaitingTickets: () => ({ count: 0, more: false }) }));
jest.mock('../src/layout/windowClass', () => ({ useWindowClass: () => ({ windowClass: mockWindow, short: false }), useLargeText: () => false, useOneLineUntilScaled: () => 1 }));
jest.mock('../src/theme/reduceMotion', () => ({ useReduceMotion: () => true }));
jest.mock('../src/features/chat/chat', () => ({
  useChat: <T,>(select: (state: Record<string, unknown>) => T): T => {
    const { useSyncExternalStore } = require('react');
    return useSyncExternalStore(
      (listener: () => void) => {
        mockListeners.add(listener);
        return () => mockListeners.delete(listener);
      },
      () => select(mockState),
    );
  },
  getChat: () => mockState,
  chatClient: () => null,
  subscribeChat: (listener: () => void) => {
    mockListeners.add(listener);
    return () => mockListeners.delete(listener);
  },
  loadArchived: async () => undefined,
  loadMoreConversations: async () => undefined,
  refreshConversations: async () => undefined,
}));
jest.mock('../src/features/chat/starred', () => ({ refreshStarred: async () => undefined }));
jest.mock('../src/features/chat/push', () => ({ pushSupported: true }));
jest.mock('../src/features/chat/ui/thread/ListSheets', () => ({ StarredSheet: () => null }));
jest.mock('../src/ui/Refresh', () => ({ Refresh: () => null }));
jest.mock('../src/ui/RowActions', () => {
  const { createElement } = require('react');
  const { View: Box } = require('react-native');
  return { RowActions: ({ children, testID }: { children: (bind: object) => unknown; testID: string }) => createElement(Box, { testID: testID.replace('conversation-', 'row-') }, children({})) };
});
jest.mock('../src/api/resource', () => ({
  ...jest.requireActual('../src/api/resource'),
  useResource: (path: string | null) => ({ data: path ? mockProgrammes : undefined, error: undefined, loading: false, refresh: async () => undefined, key: path }),
}));
jest.mock('../src/auth/useAccess', () => ({ ...jest.requireActual('../src/auth/useAccess'), useCan: () => mockTeam }));
jest.mock('../src/features/chat/ui/VoiceNote', () => ({ VoiceMiniBar: () => null }));
jest.mock('expo-router', () => ({ ...jest.requireActual('expo-router'), useRouter: () => ({ push: mockPush, back: jest.fn() }), useFocusEffect: () => undefined }));
jest.mock('@shopify/flash-list', () => {
  const { createElement, Fragment } = require('react');
  return {
    FlashList: ({ ListHeaderComponent, ListEmptyComponent, data, renderItem }: { ListHeaderComponent: unknown; ListEmptyComponent: unknown; data: unknown[]; renderItem: (row: { item: unknown }) => unknown }) =>
      createElement(Fragment, null, ListHeaderComponent, data.length ? data.map((item, index) => createElement(Fragment, { key: index }, renderItem({ item }))) : ListEmptyComponent),
  };
});

require('../src/i18n');

const mockPush = jest.fn();
const mockOpenChat = jest.fn();
const mockOpened = jest.fn();
jest.mock('../src/features/chat/newConversation', () => ({ openChatWith: (id: number) => mockOpenChat(id) }));
const { ConversationList } = require('../src/features/chat/ui/ConversationList') as typeof import('../src/features/chat/ui/ConversationList');
const { noFeatures } = require('../src/features/chat/features') as typeof import('../src/features/chat/features');

const metrics = { frame: { x: 0, y: 0, width: 411, height: 914 }, insets: { top: 24, left: 0, right: 0, bottom: 16 } };
const hidden = { includeHiddenElements: true };
const gudang = { id: 5, name: 'Sample Warehouse', client: 'Sample Client', state: 'active', state_label: 'Active', waiting: 2, last_activity_at: '2026-12-05 02:38:00' };

function conversation(id: number, extra: Partial<Conversation> = {}): Conversation {
  return { id, type: 'group', name: `Room ${id}`, partnerId: null, photo: null, unread: 0, mutedUntil: null, activityAt: id, last: null, pinned: null, archived: null, ...extra };
}

function seed(conversations: Conversation[], on: string[] = ['chat_filters', 'agents'], kaibotPartnerId: number | null = null) {
  mockState = {
    conversations,
    archived: [],
    archivedSummary: null,
    listLoading: false,
    listLoaded: true,
    listError: null,
    online: true,
    pending: [],
    features: { ...noFeatures, on, coworkerPartnerId: 90, kaibotPartnerId },
    starred: 0,
    accountId: 'u1_a',
    partnerId: 3,
  };
}

async function show() {
  await render(
    <SafeAreaProvider initialMetrics={metrics}>
      <ConversationList selectedId={null} onOpen={mockOpened} onNew={() => undefined} archive={false} />
    </SafeAreaProvider>,
  );
}

const chipLabels = () => ['all', 'unread', 'mention', 'rooms', 'agent'].filter((name) => screen.queryByTestId(`chat-filter-${name}`)).map((name) => within(screen.getByTestId(`chat-filter-${name}`)).getAllByText(/./).map((node) => node.props.children).join(' '));

beforeEach(() => {
  mockTeam = true;
  mockProgrammes = [gudang];
  mockPush.mockClear();
  mockOpenChat.mockReset();
  mockOpened.mockClear();
});

describe('KaiBot in the Chat list', () => {
  const on = ['chat_filters', 'agents', 'kaibot'];

  it('offers KaiBot until its chat exists, and opens that chat through lab0', async () => {
    mockOpenChat.mockResolvedValue({ ok: true, value: 44 });
    seed([conversation(1)], on, 77);
    await show();
    const row = screen.getByTestId('chat-kaibot-open');
    expect(within(row).getByText('KaiBot')).toBeTruthy();
    expect(within(row).getByTestId('kaibot-avatar', hidden)).toBeTruthy();
    await fireEvent.press(row);
    expect(mockOpenChat).toHaveBeenCalledWith(77);
    expect(mockOpened).toHaveBeenCalledWith(44);
  });

  it('shows one KaiBot entry: no separate programme row next to it', async () => {
    seed([conversation(1)], on, 77);
    await show();
    expect(screen.getByTestId('chat-kaibot-open')).toBeTruthy();
    expect(screen.queryByTestId('chat-coworker-open')).toBeNull();
    expect(screen.getAllByText('KaiBot')).toHaveLength(1);
    seed([conversation(3, { type: 'chat', partnerId: 77, name: 'KaiBot', bot: 'kaibot', agent: true })], on, 77);
    await show();
    expect(screen.queryByTestId('chat-coworker-open')).toBeNull();
    expect(screen.getAllByText('KaiBot')).toHaveLength(1);
  });

  it('leaves the house bot chat out next to the KaiBot offer, under every chip and in the counts', async () => {
    const house = conversation(5, { type: 'chat', partnerId: 90, name: 'Coworker', agent: true, unread: 2, mentioned: true });
    seed([house, conversation(1)], on, 77);
    await show();
    expect(screen.getByTestId('chat-kaibot-open')).toBeTruthy();
    expect(screen.queryByTestId('row-5')).toBeNull();
    expect(screen.queryByText('Coworker')).toBeNull();
    expect(chipLabels()).toEqual(['All', 'Unread', 'Mentions', 'Groups', 'Bots']);
    await fireEvent.press(screen.getByTestId('chat-filter-agent'));
    expect(screen.queryByTestId('row-5')).toBeNull();
    expect(screen.getAllByText('KaiBot')).toHaveLength(1);
  });

  it('shows only the KaiBot chat when the reader also has a house bot chat', async () => {
    seed([conversation(5, { type: 'chat', partnerId: 90, name: 'KaiBot', agent: true }), conversation(3, { type: 'chat', partnerId: 77, name: 'KaiBot', bot: 'kaibot', agent: true })], on, 77);
    await show();
    expect(screen.getByTestId('row-3')).toBeTruthy();
    expect(screen.queryByTestId('row-5')).toBeNull();
    expect(screen.queryByTestId('chat-kaibot-open')).toBeNull();
    expect(screen.getAllByText('KaiBot')).toHaveLength(1);
  });

  it('keeps the house bot chat while the server has KaiBot off', async () => {
    seed([conversation(5, { type: 'chat', partnerId: 90, name: 'KaiBot', agent: true, unread: 1 })], ['chat_filters', 'agents'], 77);
    await show();
    expect(screen.getByTestId('row-5')).toBeTruthy();
    expect(chipLabels()).toEqual(['All', 'Unread 1', 'Mentions', 'Groups', 'Bots']);
  });

  it('lists the existing KaiBot chat with the KaiBot avatar instead of the offer', async () => {
    seed([conversation(3, { type: 'chat', partnerId: 77, name: 'KaiBot', bot: 'kaibot', agent: true })], on, 77);
    await show();
    expect(screen.queryByTestId('chat-kaibot-open')).toBeNull();
    expect(within(screen.getByTestId('row-3')).getByTestId('kaibot-avatar', hidden)).toBeTruthy();
  });

  it('shows no KaiBot while the server has it off, has no KaiBot partner, or for people outside the team', async () => {
    seed([], ['chat_filters', 'agents'], 77);
    await show();
    expect(screen.queryByTestId('chat-kaibot-open')).toBeNull();
    seed([], on, null);
    await show();
    expect(screen.queryByTestId('chat-kaibot-open')).toBeNull();
    mockTeam = false;
    seed([], on, 77);
    await show();
    expect(screen.queryByTestId('chat-kaibot-open')).toBeNull();
  });

  it('keeps the list in place and does not open anything when lab0 refuses the chat', async () => {
    mockOpenChat.mockResolvedValue({ ok: false, code: 'network', detail: null });
    seed([], on, 77);
    await show();
    await fireEvent.press(screen.getByTestId('chat-kaibot-open'));
    expect(mockOpened).not.toHaveBeenCalled();
    expect(screen.getByTestId('chat-kaibot-open')).toBeTruthy();
  });
});

describe('Conversation rows as the design draws them', () => {
  it('keeps the time faint even when unread, puts the count under it, and sets rows on the surface', async () => {
    const { StyleSheet } = require('react-native');
    const { colorsFor } = require('../src/theme/tokens') as typeof import('../src/theme/tokens');
    const light = colorsFor('light');
    seed([conversation(1, { unread: 3, activityAt: 2 }), conversation(2, { pinned: '2026-12-01 00:00:00' as never })]);
    await show();
    const style = (node: { props: Record<string, unknown> }) => StyleSheet.flatten(node.props.style) ?? {};
    const first = screen.getAllByTestId('conversation-1', hidden).find((node) => style(node).backgroundColor);
    expect(style(first!).backgroundColor).toBe(light.surface);
    const side = screen.getByTestId('row-side-1', hidden);
    const time = within(side).getAllByText(/./, hidden)[0];
    expect(style(time).color).toBe(light.inkFaint);
    expect(within(side).getByTestId('row-unread-1', hidden)).toHaveTextContent('3');
    expect(within(screen.getByTestId('row-side-2', hidden)).queryByTestId('row-unread-2', hidden)).toBeNull();
  });
});

describe('Muted and pinned conversation rows', () => {
  it('say Pinned to a screen reader while the unread count takes the pin\'s place', async () => {
    seed([conversation(1, { unread: 1, mutedUntil: '2026-12-06 00:00:00' as never, pinned: '2026-12-01 00:00:00' as never, activityAt: 2 })]);
    await show();
    expect(within(screen.getByTestId('row-side-1', hidden)).queryByTestId('icon-pin', hidden)).toBeNull();
    expect(screen.getByLabelText(/^Room 1, 1 unread message, Muted, Pinned, /, hidden)).toBeTruthy();
  });

  it('grey the unread count and still say Muted to a screen reader, and show the muted bell once read', async () => {
    const { StyleSheet } = require('react-native');
    const { colorsFor } = require('../src/theme/tokens') as typeof import('../src/theme/tokens');
    const light = colorsFor('light');
    seed([conversation(1, { unread: 2, mutedUntil: '2026-12-06 00:00:00' as never, activityAt: 2 }), conversation(2, { mutedUntil: '2026-12-06 00:00:00' as never })]);
    await show();
    const unread = screen.getByTestId('row-unread-1', hidden);
    expect(StyleSheet.flatten(unread.props.style).backgroundColor).toBe(light.inkFaint);
    expect(screen.getByLabelText(/^Room 1, 2 unread messages, Muted, /, hidden)).toBeTruthy();
    expect(within(screen.getByTestId('row-side-1', hidden)).queryByTestId('icon-bellOff', hidden)).toBeNull();
    expect(within(screen.getByTestId('row-side-2', hidden)).getByTestId('icon-bellOff', hidden)).toBeTruthy();
    expect(screen.getByLabelText(/^Room 2, Muted/, hidden)).toBeTruthy();
  });
});

describe('Starred messages', () => {
  it('leave the Chat list for team accounts, who open them from Search, and stay in the list for accounts without Search', async () => {
    seed([conversation(1)]);
    mockState = { ...mockState, starred: 4 };
    await show();
    expect(screen.queryByTestId('chat-starred-open', hidden)).toBeNull();
    mockTeam = false;
    await show();
    expect(screen.getByTestId('chat-starred-open', hidden)).toBeTruthy();
  });
});

describe('Settings from the Chat list', () => {
  it('gives an account with only the Chat tab its way to Settings, and leaves team accounts to the Kerja gear', async () => {
    seed([conversation(1)]);
    await show();
    expect(screen.queryByTestId('open-settings')).toBeNull();
    mockTeam = false;
    await show();
    await fireEvent.press(screen.getByTestId('open-settings'));
    expect(mockPush).toHaveBeenCalledWith('/settings');
  });
});

describe('Chat list filters', () => {
  it('orders the chips as the design does, with no Direct chip, and counts unread and unread mentions', async () => {
    seed([conversation(1, { unread: 2, mentioned: true }), conversation(2, { unread: 1 }), conversation(3, { mentioned: true })]);
    await show();
    expect(chipLabels()).toEqual(['All', 'Unread 2', 'Mentions 1', 'Groups', 'Bots']);
    expect(screen.getByTestId('chat-filter-mention').props.accessibilityLabel).toBe('Mentions, 1');
  });

  it('hides Mentions and Bots when the server has the switches off', async () => {
    seed([], []);
    await show();
    expect(chipLabels()).toEqual(['All', 'Unread', 'Groups']);
  });

  it('shows bot conversations and KaiBot under Bots, without an empty notice over KaiBot', async () => {
    seed([conversation(1, { agent: true }), conversation(2)]);
    await show();
    await fireEvent.press(screen.getByTestId('chat-filter-agent'));
    expect(screen.getByTestId('row-1')).toBeTruthy();
    expect(screen.queryByTestId('row-2')).toBeNull();
    expect(screen.getByTestId('chat-coworker-open')).toBeTruthy();
    seed([conversation(2)]);
    await show();
    await fireEvent.press(screen.getByTestId('chat-filter-agent'));
    expect(screen.queryByText('No conversations with a bot yet.')).toBeNull();
    expect(screen.getByTestId('chat-coworker-open')).toBeTruthy();
  });
});

describe('KaiBot of the last programme when the server has no KaiBot chat', () => {
  it('lists KaiBot as a conversation that opens the programme thread', async () => {
    seed([conversation(1)]);
    await show();
    const row = screen.getByTestId('chat-coworker-open');
    expect(within(row).getByText('KaiBot')).toBeTruthy();
    expect(within(row).getByText('Waiting for you: 2 decisions')).toBeTruthy();
    expect(within(row).getByTestId('kaibot-avatar', hidden)).toBeTruthy();
    await fireEvent.press(row);
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/program/[id]/coworker', params: { id: '5' } });
  });

  it('asks a question when nothing waits, and is absent for people outside the team or without programmes', async () => {
    mockProgrammes = [{ ...gudang, waiting: 0 }];
    seed([]);
    await show();
    expect(within(screen.getByTestId('chat-coworker-open')).getByText('Ask about Sample Warehouse')).toBeTruthy();
    expect(screen.queryByTestId('chat-coworker-waiting')).toBeNull();
    mockProgrammes = [];
    await show();
    expect(screen.queryByTestId('chat-coworker-open')).toBeNull();
    mockProgrammes = [gudang];
    mockTeam = false;
    await show();
    expect(screen.queryByTestId('chat-coworker-open')).toBeNull();
  });

  it('draws the KaiBot avatar for the chat with the house bot and initials for people', async () => {
    seed([conversation(1, { type: 'chat', partnerId: 90, name: 'KaiBot' }), conversation(2, { type: 'chat', partnerId: 7, name: 'Budi Santoso' })]);
    await show();
    expect(within(screen.getByTestId('row-1')).getByTestId('kaibot-avatar', hidden)).toBeTruthy();
    expect(within(screen.getByTestId('row-2')).queryByTestId('kaibot-avatar', hidden)).toBeNull();
    expect(within(screen.getByTestId('row-2')).getByText('BS', hidden)).toBeTruthy();
  });

  it('no longer offers a Tickets shortcut in Chat, and starts a new chat from the top bar', async () => {
    seed([conversation(1)]);
    await show();
    expect(screen.queryByTestId('chat-tickets-open')).toBeNull();
    expect(screen.getByTestId('chat-new')).toBeTruthy();
  });
});

describe('Chat list offline note', () => {
  it('draws no network as a neutralBand note with the wifi-off icon, as the design draws the offline state', async () => {
    seed([conversation(1)]);
    mockState = { ...mockState, online: false };
    await show();
    const note = screen.getByTestId('chat-offline');
    expect(StyleSheet.flatten(note.props.style).backgroundColor).toBe(colorsFor('light').neutralBand);
    expect(within(note).getByTestId('icon-wifiOff', hidden)).toBeTruthy();
  });
});
