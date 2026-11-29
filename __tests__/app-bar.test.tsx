import { fireEvent, render, screen, within } from '@testing-library/react-native';
import { RefreshControl, ScrollView, StyleSheet } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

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
jest.mock('../src/features/activity/OdooActivities', () => ({ OdooActivities: ({ sources }: { sources: unknown }) => sources }));
jest.mock('../src/features/activity/DiscoveryActivities', () => ({ DiscoveryActivities: ({ sources }: { sources: unknown }) => sources }));
jest.mock('expo-sqlite/kv-store', () => ({ getItemSync: () => null, setItemSync: () => undefined, removeItemSync: () => undefined }));
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn(), back: jest.fn(), navigate: jest.fn(), setParams: jest.fn() }), useLocalSearchParams: () => ({}) }));
jest.mock('../src/features/chat/ui/ConversationList', () => ({ ConversationList: () => null }));
jest.mock('../src/features/chat/ui/ThreadView', () => ({ ThreadView: () => null }));
jest.mock('../src/features/chat/ui/list/NewConversationSheet', () => ({ NewConversationSheet: () => null }));
jest.mock('../src/features/chat/selection', () => ({ focusedMessage: () => null, selectChannel: jest.fn(), selectedChannel: () => null, useSelectedChannel: () => null }));
jest.mock('expo-linking', () => ({ openURL: jest.fn() }));
jest.mock('expo-network', () => ({ useNetworkState: () => ({ isConnected: true, isInternetReachable: true }) }));
jest.mock('../src/auth/session', () => ({
  useSession: () => ({ active: { id: 'u1_a', name: 'Budi Santoso', partnerId: 3, origin: 'https://a.test' } }),
  accountKnown: () => true,
  onAccountForgotten: () => () => undefined,
}));
jest.mock('../src/api/resource', () => ({
  useResource: () => ({ data: null, loading: true, error: undefined, refresh: jest.fn() }),
  update: jest.fn(),
}));
jest.mock('../src/features/activity/useActivityOverview', () => ({ useActivityOverview: () => ({ data: null, loading: true, error: undefined, refresh: jest.fn() }) }));
jest.mock('../src/features/discovery/api', () => ({ briefing: jest.fn() }));

require('../src/i18n');
const i18n = require('../src/i18n').default as typeof import('../src/i18n').default;
const { ActivityScreen } = require('../src/features/activity/ActivityScreen') as typeof import('../src/features/activity/ActivityScreen');
const { ChatHome } = require('../src/features/chat/ui/ChatHome') as typeof import('../src/features/chat/ui/ChatHome');
const { ClientHome } = require('../src/features/client/ClientHome') as typeof import('../src/features/client/ClientHome');
const { TopAppBar, useScrolledUnder } = require('../src/ui/AppBar') as typeof import('../src/ui/AppBar');
const { Refresh } = require('../src/ui/Refresh') as typeof import('../src/ui/Refresh');
const { PushHeader } = require('../src/ui/PushHeader') as typeof import('../src/ui/PushHeader');

const frame = { x: 0, y: 0, width: 390, height: 844 };
const insets = { top: 47, right: 0, bottom: 34, left: 0 };
const androidIndicatorDiameter = 40;

function style(testID: string) {
  return StyleSheet.flatten(screen.getByTestId(testID, { includeHiddenElements: true }).props.style) ?? {};
}

describe('top app bar', () => {
  test('a tab screen has one title, and it sits in the bar row with Search and the profile avatar', async () => {
    await render(
      <SafeAreaProvider initialMetrics={{ frame, insets }}>
        <ActivityScreen />
      </SafeAreaProvider>,
    );
    const title = i18n.t('tabs.activity');
    const headers = screen.getAllByRole('header', { name: title });
    expect(headers).toHaveLength(1);

    const bar = screen.getByTestId('app-bar');
    expect(within(bar).getByRole('header')).toBe(headers[0]);
    expect(within(bar).getByTestId('open-search')).toBeTruthy();
    expect(within(bar).getByTestId('open-settings')).toBeTruthy();
    expect(style('app-bar')).toMatchObject({ flexDirection: 'row', alignItems: 'center', height: 64 });
    expect(style('app-bar').position).toBeUndefined();
    expect(within(screen.getByTestId('app-bar-surface')).getByTestId('app-bar')).toBe(bar);
    expect(style('app-bar-title').opacity ?? 1).toBe(1);
    expect(screen.getByTestId('app-bar-title').props.importantForAccessibility ?? 'auto').toBe('auto');
  });

  test('the bar surface reaches under the status bar, so both bands share one colour, and the screen adds no second top inset', async () => {
    await render(
      <SafeAreaProvider initialMetrics={{ frame, insets }}>
        <ActivityScreen />
      </SafeAreaProvider>,
    );
    expect(style('app-bar-surface').paddingTop).toBe(insets.top);
    expect(style('app-bar-surface').backgroundColor).toBeTruthy();
    expect(style('app-bar').backgroundColor).toBeUndefined();
    expect(screen.getByTestId('tab-activity').props.edges.top).toBe('off');
  });

  test('the Chat tab leaves the top inset to its bar as well', async () => {
    await render(
      <SafeAreaProvider initialMetrics={{ frame, insets }}>
        <ChatHome />
      </SafeAreaProvider>,
    );
    expect(screen.getByTestId('tab-chat').props.edges.top).toBe('off');
  });

  test('the client Home tab leaves the top inset to its bar, so its bar starts where Chat starts', async () => {
    await render(
      <SafeAreaProvider initialMetrics={{ frame, insets }}>
        <ClientHome />
      </SafeAreaProvider>,
    );
    expect(style('app-bar-surface').paddingTop).toBe(insets.top);
    expect(screen.getByTestId('tab-home').props.edges.top).toBe('off');
  });

  test('the bar tints once the list scrolls under it and clears again at the top, without re-rendering the screen', async () => {
    let screenRenders = 0;
    function Probe() {
      screenRenders += 1;
      const bar = useScrolledUnder();
      return (
        <>
          <TopAppBar title="Chat" scrolled={bar.scrolled} />
          <ScrollView testID="list" onScroll={bar.onScroll} />
        </>
      );
    }
    await render(
      <SafeAreaProvider initialMetrics={{ frame, insets }}>
        <Probe />
      </SafeAreaProvider>,
    );
    const resting = style('app-bar-surface').backgroundColor;
    const rendered = screenRenders;
    await fireEvent.scroll(screen.getByTestId('list'), { nativeEvent: { contentOffset: { x: 0, y: 1 } } });
    await fireEvent.scroll(screen.getByTestId('list'), { nativeEvent: { contentOffset: { x: 0, y: 40 } } });
    expect(style('app-bar-surface').backgroundColor).not.toBe(resting);
    expect(style('app-bar-surface').paddingTop).toBe(insets.top);
    expect(style('app-bar').backgroundColor).toBeUndefined();
    await fireEvent.scroll(screen.getByTestId('list'), { nativeEvent: { contentOffset: { x: 0, y: 0 } } });
    expect(style('app-bar-surface').backgroundColor).toBe(resting);
    expect(style('app-bar-title').opacity ?? 1).toBe(1);
    expect(screenRenders).toBe(rendered);
  });
});

describe('pushed screen header', () => {
  test('keeps the tab bar row, so moving between a tab and a pushed screen shifts neither the title size nor the row height', async () => {
    function Bars() {
      const bar = useScrolledUnder();
      return (
        <>
          <TopAppBar title="Chat" scrolled={bar.scrolled} />
          <PushHeader title="Settings" subtitle="Programme" testID="push-header" />
        </>
      );
    }
    await render(
      <SafeAreaProvider initialMetrics={{ frame, insets }}>
        <Bars />
      </SafeAreaProvider>,
    );
    expect(style('push-header').minHeight).toBe(style('app-bar').height);
    expect(style('push-header').paddingHorizontal).toBe(style('app-bar').paddingHorizontal);
    const [tab, pushed] = screen.getAllByRole('header');
    expect(StyleSheet.flatten(pushed.props.style).fontSize).toBe(StyleSheet.flatten(tab.props.style).fontSize);
    expect(screen.getByTestId('header-back')).toBeTruthy();
  });
});

describe('pull to refresh', () => {
  test('the Android indicator starts inside the list, so no pull depth shows a clipped circle', async () => {
    let drawn: { type: unknown; props: { progressViewOffset?: number } } | undefined;
    function Probe() {
      drawn = Refresh({ onRefresh: async () => undefined }) as typeof drawn;
      return null;
    }
    await render(<Probe />);
    expect(drawn?.type).toBe(RefreshControl);
    expect((drawn?.props.progressViewOffset ?? 0) - androidIndicatorDiameter).toBeGreaterThanOrEqual(0);
  });
});
