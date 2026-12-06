import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

const mockSwitch = jest.fn();
const mockSpring = jest.fn((value: unknown) => value);
const mockSelection = jest.fn(async () => undefined);
let mockFocused = 'index';
let mockPending = 0;
let mockWaiting = 0;
let mockMore = false;
let mockWindow: 'compact' | 'medium' | 'expanded' = 'compact';
let mockKeyboard = false;
let mockReduceMotion = false;

jest.mock('react-native-reanimated', () => {
  const { View } = require('react-native');
  const chain = (): unknown => new Proxy(() => undefined, { get: () => chain(), apply: () => chain() });
  return {
    __esModule: true,
    default: { View, Text: require('react-native').Text },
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
    withSpring: (value: unknown) => mockSpring(value),
    withTiming: (value: unknown) => value,
    interpolateColor: (_: number, __: number[], colors: string[]) => colors[1],
  };
});
jest.mock('expo-router/ui', () => {
  const { View, Text: Words } = require('react-native');
  const { useTabBarSpace: useSpace } = require('../src/layout/tabBar');
  function Probe() {
    return <Words testID="tab-space">{String(useSpace())}</Words>;
  }
  return {
    Tabs: ({ children, style }: { children: unknown; style: unknown }) => <View style={style}>{children}</View>,
    TabList: () => null,
    TabTrigger: () => null,
    TabSlot: () => <Probe />,
    defaultTabsSlotRender: () => null,
    useTabTrigger: ({ name }: { name: string }) => ({ trigger: { isFocused: name === mockFocused }, switchTab: mockSwitch }),
  };
});
jest.mock('expo-haptics', () => ({ selectionAsync: () => mockSelection(), performAndroidHapticsAsync: async () => undefined, AndroidHaptics: { Virtual_Key: 'virtual-key' } }));
jest.mock('react-native-keyboard-controller', () => ({ useKeyboardState: (pick: (state: { isVisible: boolean; height: number }) => unknown) => pick({ isVisible: mockKeyboard, height: 0 }) }));
jest.mock('../src/features/mom/recorder', () => ({ useRecording: () => null }));
jest.mock('expo-sqlite/kv-store', () => ({ getItemSync: () => null, setItemSync: () => undefined, removeItemSync: () => undefined }));
jest.mock('../src/features/activity/useActivityOverview', () => ({ useLateActivities: () => mockPending }));
jest.mock('../src/features/tasks/TicketsPane', () => ({ useWaitingTickets: () => ({ count: mockWaiting, more: mockMore }) }));
jest.mock('../src/layout/windowClass', () => ({ useWindowClass: () => ({ windowClass: mockWindow }) }));
jest.mock('../src/theme/reduceMotion', () => ({ useReduceMotion: () => mockReduceMotion }));

require('../src/i18n');
const { BarTabs } = require('../src/layout/BarTabs') as typeof import('../src/layout/BarTabs');
const { tabBarCover, tabBarHeight, useTabBarSpace } = require('../src/layout/tabBar') as typeof import('../src/layout/tabBar');
const { colorsFor } = require('../src/theme/tokens') as typeof import('../src/theme/tokens');

const metrics = { frame: { x: 0, y: 0, width: 411, height: 914 }, insets: { top: 24, left: 0, right: 0, bottom: 16 } };
const hidden = { includeHiddenElements: true };
const colors = colorsFor('light');
const tabs = ['home', 'chat', 'tasks', 'work'];

function tree() {
  return (
    <SafeAreaProvider initialMetrics={metrics}>
      <BarTabs />
    </SafeAreaProvider>
  );
}

const selected = (name: string) => screen.getByTestId(`tab-button-${name}`).props.accessibilityState.selected;
const flat = (testID: string) => Object.assign({}, ...[screen.getByTestId(testID, hidden).props.style].flat(3).filter(Boolean));

beforeEach(() => {
  mockSwitch.mockClear();
  mockSelection.mockClear();
  mockFocused = 'index';
  mockPending = 0;
  mockWaiting = 0;
  mockMore = false;
  mockWindow = 'compact';
  mockKeyboard = false;
  mockReduceMotion = false;
});

describe('Kaitech Teduh bottom tab bar', () => {
  test('a team member gets Beranda, Chat, Tugas and Kerja in that order, every label visible on one line', async () => {
    await render(tree());
    expect(screen.getByTestId('navigation-bar')).toBeTruthy();
    expect(screen.queryByTestId('navigation-rail')).toBeNull();
    const order = screen.getAllByRole('tab').map((tab) => tab.props.testID);
    expect(order).toEqual(tabs.map((name) => `tab-button-${name}`));
    for (const name of tabs) {
      const label = screen.getByTestId(`tab-label-${name}`, hidden);
      expect(label.props.numberOfLines).toBe(1);
      expect(label.props.maxFontSizeMultiplier).toBe(1.3);
    }
    expect(screen.getByText('Home')).toBeTruthy();
    expect(screen.getByText('Tasks')).toBeTruthy();
    expect(screen.getByText('Work')).toBeTruthy();
  });

  test('the bar is a flat surface with a full top edge', async () => {
    await render(tree());
    expect(flat('tab-bar')).toMatchObject({ backgroundColor: colors.surface, borderColor: colors.line, borderTopWidth: 1 });
  });

  test('every tab is a slot of the same width and at least the 48 dp touch target tall', async () => {
    await render(tree());
    expect(tabBarHeight).toBeGreaterThanOrEqual(48);
    for (const name of tabs) expect(flat(`tab-button-${name}`)).toMatchObject({ flex: 1 });
  });

  test('tapping another tab switches to its route with a light haptic; tapping the current tab does neither', async () => {
    await render(tree());
    await act(async () => fireEvent.press(screen.getByTestId('tab-button-work')));
    expect(mockSwitch).toHaveBeenCalledWith('work', {});
    expect(mockSelection).toHaveBeenCalledTimes(1);
    mockSwitch.mockClear();
    mockSelection.mockClear();
    await act(async () => fireEvent.press(screen.getByTestId('tab-button-chat')));
    expect(mockSwitch).not.toHaveBeenCalled();
    expect(mockSelection).not.toHaveBeenCalled();
  });

  test('the selected tab gets the select indicator and the fill icon, the others hide their indicator', async () => {
    mockFocused = 'tasks';
    await render(tree());
    expect(selected('tasks')).toBe(true);
    expect(selected('chat')).toBe(false);
    expect(flat('tab-highlight-tasks')).toMatchObject({ backgroundColor: colors.select, opacity: 1 });
    expect(flat('tab-highlight-chat')).toMatchObject({ opacity: 0 });
  });

  test('a route that is not one of the tabs selects no tab', async () => {
    mockFocused = 'settings';
    await render(tree());
    for (const name of tabs) expect(selected(name)).toBe(false);
  });

  test('nothing late and no ticket waiting shows no badge and says no count', async () => {
    await render(tree());
    expect(screen.queryByTestId('tab-badge-tasks', hidden)).toBeNull();
    expect(screen.getByTestId('tab-button-tasks').props.accessibilityLabel).toBe('Tasks');
  });

  test('late tasks and tickets waiting on me add up to the Tugas badge, capped at 99+, and the tab speaks the full count', async () => {
    mockPending = 140;
    mockWaiting = 10;
    await render(tree());
    expect(screen.getByTestId('tab-badge-tasks', hidden)).toBeTruthy();
    expect(screen.getByText('99+', hidden)).toBeTruthy();
    expect(screen.getByTestId('tab-button-tasks').props.accessibilityLabel).toMatch(/150/);
    expect(flat('tab-badge-tasks')).toMatchObject({ backgroundColor: colors.dangerInk });
  });

  test('when the first page of waiting tickets is full the badge and the spoken count say at least that many', async () => {
    mockPending = 2;
    mockWaiting = 50;
    mockMore = true;
    await render(tree());
    expect(screen.getByText('52+', hidden)).toBeTruthy();
    expect(screen.getByTestId('tab-button-tasks').props.accessibilityLabel).toBe('Tasks, at least 52 late or waiting on you');
  });

  test('while the keyboard is up the bar slides away and takes no touches', async () => {
    mockKeyboard = true;
    await render(tree());
    expect(screen.getByTestId('tab-bar').props.pointerEvents).toBe('none');
  });

  test('tab screens get the space the bar covers, from one source', async () => {
    await render(tree());
    expect(screen.getByTestId('tab-space').props.children).toBe(String(tabBarCover(16)));
    expect(tabBarCover(16, 1)).toBe(16 + tabBarHeight);
    expect(flat('tab-bar').paddingBottom).toBe(16);
  });

  test('the bar is the design 62 dp at normal text and grows with the label up to 130%', () => {
    expect(tabBarCover(0, 1)).toBe(62);
    expect(tabBarCover(0, 0.85)).toBe(62);
    expect(tabBarCover(0, 1.3)).toBe(67);
    expect(tabBarCover(0, 2)).toBe(67);
  });

  test('screens outside the tabs get no tab bar space', async () => {
    function Outside() {
      return <Text testID="outside">{String(useTabBarSpace())}</Text>;
    }
    await render(<Outside />);
    expect(screen.getByTestId('outside').props.children).toBe('0');
  });

  test.each(['medium', 'expanded'] as const)('a %s window gets the rail instead of the bar, with no bottom space, and the rail switches tabs', async (windowClass) => {
    mockWindow = windowClass;
    mockFocused = 'tasks';
    mockPending = 3;
    await render(tree());
    expect(screen.queryByTestId('navigation-bar')).toBeNull();
    expect(screen.getByTestId('navigation-rail')).toBeTruthy();
    expect(screen.getByTestId('tab-space').props.children).toBe('0');
    expect(selected('tasks')).toBe(true);
    expect(screen.getByTestId('tab-badge-tasks')).toBeTruthy();
    await act(async () => fireEvent.press(screen.getByTestId('tab-button-work')));
    expect(mockSwitch).toHaveBeenCalledWith('work', {});
  });
});
