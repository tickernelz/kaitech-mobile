import { render, screen, within } from '@testing-library/react-native';
import { RefreshControl, StyleSheet } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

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
jest.mock('../src/features/tasks/TasksPane', () => ({ TasksPane: ({ header }: { header: unknown }) => header }));
jest.mock('../src/features/chat/chat', () => ({ ...jest.requireActual('../src/features/chat/chat'), useChat: (pick: (state: { features: { on: string[] } }) => unknown) => pick({ features: { on: [] } }) }));
jest.mock('expo-sqlite/kv-store', () => ({ getItemSync: () => null, setItemSync: () => undefined, removeItemSync: () => undefined }));
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn(), back: jest.fn(), navigate: jest.fn(), setParams: jest.fn() }), useLocalSearchParams: () => ({}), useFocusEffect: () => undefined }));
jest.mock('../src/features/chat/ui/ConversationList', () => ({ ConversationList: () => null }));
jest.mock('../src/features/chat/ui/ThreadView', () => ({ ThreadView: () => null }));
jest.mock('../src/features/chat/ui/list/NewConversationSheet', () => ({ NewConversationSheet: () => null }));
jest.mock('../src/features/chat/selection', () => ({ focusedMessage: () => null, selectChannel: jest.fn(), selectedChannel: () => null, useSelectedChannel: () => null }));
jest.mock('expo-linking', () => ({ openURL: jest.fn() }));
jest.mock('expo-network', () => require('./fixtures/network').expoNetwork);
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
let mockWindow: 'compact' | 'expanded' = 'compact';
jest.mock('../src/layout/windowClass', () => ({ ...jest.requireActual('../src/layout/windowClass'), useWindowClass: () => ({ windowClass: mockWindow, width: mockWindow === 'compact' ? 390 : 1192, height: 844, landscape: mockWindow !== 'compact', short: false }) }));

require('../src/i18n');
const i18n = require('../src/i18n').default as typeof import('../src/i18n').default;
const { TasksScreen } = require('../src/features/tasks/TasksScreen') as typeof import('../src/features/tasks/TasksScreen');
const { ChatHome } = require('../src/features/chat/ui/ChatHome') as typeof import('../src/features/chat/ui/ChatHome');
const { ClientHome } = require('../src/features/client/ClientHome') as typeof import('../src/features/client/ClientHome');
const { TopAppBar } = require('../src/ui/AppBar') as typeof import('../src/ui/AppBar');
const { Refresh } = require('../src/ui/Refresh') as typeof import('../src/ui/Refresh');
const { PushHeader } = require('../src/ui/PushHeader') as typeof import('../src/ui/PushHeader');

const frame = { x: 0, y: 0, width: 390, height: 844 };
const insets = { top: 47, right: 0, bottom: 34, left: 0 };
const androidIndicatorDiameter = 40;

function style(testID: string) {
  return StyleSheet.flatten(screen.getByTestId(testID, { includeHiddenElements: true }).props.style) ?? {};
}

describe('top app bar', () => {
  test('a tab screen has one title after the K mark, and it sits in the bar row with Search', async () => {
    await render(
      <SafeAreaProvider initialMetrics={{ frame, insets }}>
        <TasksScreen />
      </SafeAreaProvider>,
    );
    const title = i18n.t('tabs.tasks');
    const headers = screen.getAllByRole('header', { name: title });
    expect(headers).toHaveLength(1);

    const bar = screen.getByTestId('app-bar');
    expect(within(bar).getByRole('header')).toBe(headers[0]);
    expect(within(bar).getByTestId('open-search')).toBeTruthy();
    expect(within(bar).getByTestId('k-mark', { includeHiddenElements: true })).toBeTruthy();
    expect(within(bar).queryByTestId('open-settings')).toBeNull();
    expect(style('app-bar')).toMatchObject({ flexDirection: 'row', alignItems: 'center', height: 56 });
    expect(style('app-bar').position).toBeUndefined();
    expect(within(screen.getByTestId('app-bar-surface')).getByTestId('app-bar')).toBe(bar);
    expect(style('app-bar-title').opacity ?? 1).toBe(1);
    expect(screen.getByTestId('app-bar-title').props.importantForAccessibility ?? 'auto').toBe('auto');
  });

  test('the bar surface reaches under the status bar, so both bands share one colour, and the screen adds no second top inset', async () => {
    await render(
      <SafeAreaProvider initialMetrics={{ frame, insets }}>
        <TasksScreen />
      </SafeAreaProvider>,
    );
    expect(style('app-bar-surface').paddingTop).toBe(insets.top);
    expect(style('app-bar-surface').backgroundColor).toBeTruthy();
    expect(style('app-bar').backgroundColor).toBeUndefined();
    expect(screen.getByTestId('tab-tasks').props.edges.top).toBe('off');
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
});

describe('tablet panel head (figcraft Kepala panel)', () => {
  afterEach(() => {
    mockWindow = 'compact';
  });

  test('beside the rail a tab bar drops the K mark, stands 64 dp with the 19/26 title, and ends on a line', async () => {
    mockWindow = 'expanded';
    await render(
      <SafeAreaProvider initialMetrics={{ frame, insets }}>
        <TopAppBar title="Beranda" />
      </SafeAreaProvider>,
    );
    expect(screen.queryByTestId('k-mark', { includeHiddenElements: true })).toBeNull();
    expect(style('app-bar')).toMatchObject({ height: 64, paddingLeft: 20, paddingRight: 8 });
    expect(style('app-bar-surface').borderBottomWidth).toBeGreaterThan(0);
    expect(style('app-bar-title')).toMatchObject({ fontSize: 19, lineHeight: 26 });
  });

  test('a pushed header beside the rail is 64 dp with the 19/26 title', async () => {
    mockWindow = 'expanded';
    await render(
      <SafeAreaProvider initialMetrics={{ frame, insets }}>
        <PushHeader title="Persetujuan" back={false} testID="panel-head" />
      </SafeAreaProvider>,
    );
    expect(style('panel-head').minHeight).toBe(64);
    expect(StyleSheet.flatten(screen.getByText('Persetujuan').props.style)).toMatchObject({ fontSize: 19, lineHeight: 26 });
  });
});

describe('pushed screen header', () => {
  test('keeps the tab bar row height and draws the design pushed title, 17/24 on the spine colour', async () => {
    function Bars() {
      return (
        <>
          <TopAppBar title="Chat" />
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
    expect(style('push-header-top').backgroundColor).toBe(style('app-bar-surface').backgroundColor);
    expect(screen.getByTestId('push-header-top').props.edges).toMatchObject({ top: 'additive', bottom: 'off' });
    const [tab, pushed] = screen.getAllByRole('header');
    expect(StyleSheet.flatten(tab.props.style).fontSize).toBe(19);
    expect(StyleSheet.flatten(pushed.props.style).fontSize).toBe(17);
    expect(screen.getByTestId('header-back')).toBeTruthy();
  });

  test('keeps the title on one line at normal text size and lets it wrap to two at large text', async () => {
    const dimensions = jest.spyOn(require('react-native/Libraries/Utilities/useWindowDimensions'), 'default');
    for (const [fontScale, lines] of [
      [1, 1],
      [1.3, 2],
    ]) {
      dimensions.mockReturnValue({ width: 390, height: 844, scale: 3, fontScale });
      await render(
        <SafeAreaProvider initialMetrics={{ frame, insets }}>
          <PushHeader title="A long pushed screen title" />
        </SafeAreaProvider>,
      );
      expect(screen.getByRole('header').props.numberOfLines).toBe(lines);
    }
    dimensions.mockRestore();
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
