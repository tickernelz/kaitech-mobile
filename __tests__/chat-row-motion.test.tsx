import { act, render, screen } from '@testing-library/react-native';
import { LayoutAnimation, StyleSheet } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import type { Conversation } from '../src/features/chat/types';

let mockState: Record<string, unknown> = {};
const mockListeners = new Set<() => void>();
const mockFocus = { value: true };
const mockPrepared = jest.fn();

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
    useReducedMotion: () => false,
    FadeIn: chain(),
    withTiming: (value: unknown) => value,
    defineAnimation: (value: unknown) => value,
  };
});
jest.mock('expo-haptics', () => ({ selectionAsync: async () => undefined, performAndroidHapticsAsync: async () => undefined, AndroidHaptics: { Virtual_Key: 'virtual-key' } }));
jest.mock('expo-sqlite/kv-store', () => ({ getItemSync: () => null, setItemSync: () => undefined, removeItemSync: () => undefined }));
const mockBlurs = new Set<() => void>();
jest.mock('expo-router', () => {
  const { useEffect } = require('react');
  return {
    useRouter: () => ({ push: jest.fn(), back: jest.fn() }),
    useFocusEffect: (effect: () => (() => void) | void) =>
      useEffect(() => {
        if (!mockFocus.value) return undefined;
        const cleanup = effect();
        if (!cleanup) return undefined;
        mockBlurs.add(cleanup);
        return () => {
          if (mockBlurs.delete(cleanup)) cleanup();
        };
      }, [effect]),
  };
});

async function blur() {
  await act(async () => {
    mockFocus.value = false;
    mockBlurs.forEach((cleanup) => cleanup());
    mockBlurs.clear();
  });
}
jest.mock('../src/layout/windowClass', () => ({ useWindowClass: () => ({ windowClass: 'compact', short: false, width: 411 }), useLargeText: () => false }));
jest.mock('../src/ui/glass', () => ({ useSeeThrough: () => false, useSurface: () => 'solid' }));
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
jest.mock('../src/screens/HeaderActions', () => ({ HeaderActions: () => null }));
jest.mock('../src/features/chat/ui/thread/ListSheets', () => ({ StarredSheet: () => null }));
jest.mock('../src/features/chat/ui/coworker/Tickets', () => ({ TicketsSheet: () => null }));
jest.mock('../src/ui/Refresh', () => ({ Refresh: () => null }));
jest.mock('../src/ui/RowActions', () => ({ RowActions: () => null }));
jest.mock('../src/features/chat/ui/VoiceNote', () => ({ VoiceMiniBar: () => null }));
jest.mock('@shopify/flash-list', () => {
  const { forwardRef, useImperativeHandle } = require('react');
  return {
    FlashList: forwardRef(function FlashList({ ListHeaderComponent }: { ListHeaderComponent: unknown }, ref: unknown) {
      useImperativeHandle(ref, () => ({ prepareForLayoutAnimationRender: mockPrepared }));
      return ListHeaderComponent;
    }),
  };
});

require('../src/i18n');
const { noFeatures } = require('../src/features/chat/features') as typeof import('../src/features/chat/features');
const { ConversationList } = require('../src/features/chat/ui/ConversationList') as typeof import('../src/features/chat/ui/ConversationList');

const metrics = { frame: { x: 0, y: 0, width: 411, height: 914 }, insets: { top: 24, left: 0, right: 0, bottom: 16 } };

function conversation(id: number): Conversation {
  return { id, type: 'group', name: `Room ${id}`, partnerId: null, photo: null, unread: 0, mutedUntil: null, activityAt: id, last: null, pinned: null, archived: false };
}

function seed(conversations: Conversation[]) {
  mockState = { conversations, archived: null, archivedSummary: null, listLoading: false, listLoaded: true, listError: null, online: true, pending: [], features: noFeatures, starred: 0, accountId: 'u1_a', partnerId: 3 };
}

async function reorder(conversations: Conversation[]) {
  await act(async () => {
    mockState = { ...mockState, conversations };
    mockListeners.forEach((listener) => listener());
  });
}

let configured: jest.SpyInstance;

beforeEach(() => {
  mockListeners.clear();
  mockBlurs.clear();
  mockPrepared.mockClear();
  mockFocus.value = true;
  configured = jest.spyOn(LayoutAnimation, 'configureNext').mockImplementation(() => undefined);
});

afterEach(() => configured.mockRestore());

const list = (selectedId: number | null) => (
  <SafeAreaProvider initialMetrics={metrics}>
    <ConversationList selectedId={selectedId} onOpen={() => undefined} onNew={() => undefined} archive={false} />
  </SafeAreaProvider>
);

test('a conversation moving to the top animates the list the user is looking at', async () => {
  seed([conversation(1), conversation(2), conversation(3)]);
  await render(list(null));
  await reorder([conversation(3), conversation(1), conversation(2)]);
  expect(mockPrepared).toHaveBeenCalledTimes(1);
  expect(configured).toHaveBeenCalledTimes(1);
});

test('a message reordering the list behind an open conversation never starts a screen-wide layout animation', async () => {
  seed([conversation(1), conversation(2), conversation(3)]);
  mockFocus.value = false;
  await render(list(null));
  await reorder([conversation(3), conversation(1), conversation(2)]);
  expect(configured).not.toHaveBeenCalled();
});

test('a list that was in front stops animating once a thread or Archived is pushed over it', async () => {
  seed([conversation(1), conversation(2), conversation(3)]);
  await render(list(null));
  await blur();
  await reorder([conversation(3), conversation(1), conversation(2)]);
  expect(configured).not.toHaveBeenCalled();
});

test('in two panes, a reorder while a conversation is open beside the list does not animate the thread commit', async () => {
  seed([conversation(1), conversation(2), conversation(3)]);
  await render(list(2));
  await reorder([conversation(3), conversation(1), conversation(2)]);
  expect(configured).not.toHaveBeenCalled();
});

function collapsed(testID: string): boolean {
  let node = screen.getByTestId(testID).parent;
  while (node) {
    const style = StyleSheet.flatten(node.props.style) ?? {};
    if (style.overflow === 'hidden' && 'height' in style) return style.height !== 'auto';
    node = node.parent;
  }
  return false;
}

test('a cold start shows the cached Archived row and shortcuts at full height with the first rows', async () => {
  mockState = { conversations: [], archived: null, archivedSummary: null, listLoading: false, listLoaded: false, listError: null, online: true, pending: [], features: noFeatures, starred: 0, accountId: null, partnerId: 0 };
  await render(list(null));
  await act(async () => {
    mockState = { ...mockState, accountId: 'u1_a', partnerId: 3, conversations: [conversation(1), conversation(2)], archivedSummary: { count: 1, unread: 0 }, starred: 30 };
    mockListeners.forEach((listener) => listener());
  });
  expect(collapsed('chat-archive-open')).toBe(false);
  expect(collapsed('chat-starred-open')).toBe(false);
});

test('a page added at the end of the list does not animate', async () => {
  seed([conversation(1), conversation(2)]);
  await render(list(null));
  await reorder([conversation(1), conversation(2), conversation(3)]);
  expect(configured).not.toHaveBeenCalled();
});
