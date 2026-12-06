import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { useEffect } from 'react';
import { Text } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import type { Access } from '../src/auth/access';

const mockPush = jest.fn();
const mockDismissTo = jest.fn();
let mockSession: { active: { id: string; name: string; access: Access } | null } = { active: null };
let mockRecording: { account: string } | null = null;
let mockFocused = 'index';
let mockWindow: 'compact' | 'medium' | 'expanded' = 'expanded';

jest.mock('react-native-reanimated', () => {
  const { View } = require('react-native');
  return {
    __esModule: true,
    default: { View },
    Easing: { bezier: () => (value: number) => value },
    useSharedValue: (initial: unknown) => {
      let value = initial;
      return { get: () => value, set: (next: unknown) => (value = next) };
    },
    useAnimatedStyle: (style: () => object) => style(),
    withTiming: (value: unknown) => value,
  };
});
jest.mock('expo-sqlite/kv-store', () => ({ getItemSync: () => null, setItemSync: () => undefined, removeItemSync: () => undefined }));
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush, dismissTo: mockDismissTo }) }));
jest.mock('expo-router/ui', () => ({ useTabTrigger: ({ name }: { name: string }) => ({ trigger: { isFocused: name === mockFocused }, switchTab: jest.fn() }) }));
jest.mock('../src/auth/session', () => ({ useSession: () => mockSession }));
jest.mock('../src/features/mom/recorder', () => ({ useRecording: () => mockRecording }));
jest.mock('../src/layout/useTabCounts', () => ({ useTabCounts: () => ({ home: { count: 0, more: false }, chat: { count: 4, more: false }, tasks: { count: 0, more: false }, work: { count: 0, more: false } }) }));
jest.mock('../src/theme/reduceMotion', () => ({ useReduceMotion: () => true }));
jest.mock('../src/layout/windowClass', () => ({ ...jest.requireActual('../src/layout/windowClass'), useWindowClass: () => ({ windowClass: mockWindow }) }));

require('../src/i18n');
const { NavRail, railWidth } = require('../src/layout/NavRail') as typeof import('../src/layout/NavRail');
const { RailFrame } = require('../src/layout/RailFrame') as typeof import('../src/layout/RailFrame');

const team: Access = { role: 'internal', capabilities: ['team'] };
const client: Access = { role: 'external', capabilities: ['client.home'] };
const metrics = { frame: { x: 0, y: 0, width: 1280, height: 800 }, insets: { top: 24, left: 20, right: 0, bottom: 16 } };
const hidden = { includeHiddenElements: true };
const flat = (testID: string) => Object.assign({}, ...[screen.getByTestId(testID, hidden).props.style].flat(3).filter(Boolean));

function rail() {
  return (
    <SafeAreaProvider initialMetrics={metrics}>
      <NavRail />
    </SafeAreaProvider>
  );
}

beforeEach(() => {
  mockPush.mockClear();
  mockDismissTo.mockClear();
  mockRecording = null;
  mockFocused = 'index';
  mockWindow = 'expanded';
  mockSession = { active: { id: 'u1_a', name: 'Dewi Lestari', access: team } };
});

describe('tablet navigation rail (figcraft Rail navigasi)', () => {
  test('a team member gets the K mark, the Record button, four labelled tabs and their initials at the bottom', async () => {
    await render(rail());
    expect(screen.getByTestId('k-mark', hidden)).toBeTruthy();
    expect(screen.getByTestId('rail-record')).toBeTruthy();
    expect(screen.getAllByRole('tab').map((tab) => tab.props.testID)).toEqual(['tab-button-home', 'tab-button-chat', 'tab-button-tasks', 'tab-button-work']);
    for (const label of ['Home', 'Chat', 'Tasks', 'Work']) expect(screen.getByText(label)).toBeTruthy();
    expect(screen.getByTestId('tab-button-chat').props.accessibilityState.selected).toBe(true);
    expect(screen.getByTestId('tab-badge-chat', hidden)).toBeTruthy();
    expect(screen.getByText('DL')).toBeTruthy();
  });

  test('Record opens a new meeting, or the recording this account is making; the avatar opens settings', async () => {
    const view = await render(rail());
    await act(async () => fireEvent.press(screen.getByTestId('rail-record')));
    expect(mockPush).toHaveBeenLastCalledWith('/mom/new');
    mockRecording = { account: 'u1_a' };
    await view.rerender(rail());
    await act(async () => fireEvent.press(screen.getByTestId('rail-record')));
    expect(mockPush).toHaveBeenLastCalledWith('/mom/record');
    mockRecording = { account: 'u2_b' };
    await view.rerender(rail());
    await act(async () => fireEvent.press(screen.getByTestId('rail-record')));
    expect(mockPush).toHaveBeenLastCalledWith('/mom/new');
    await act(async () => fireEvent.press(screen.getByTestId('rail-account')));
    expect(mockPush).toHaveBeenLastCalledWith('/settings');
  });

  test('a client account gets no Record button and only the tabs it may open', async () => {
    mockSession = { active: { id: 'c1_a', name: 'Rian', access: client } };
    await render(rail());
    expect(screen.queryByTestId('rail-record')).toBeNull();
    expect(screen.getAllByRole('tab').map((tab) => tab.props.testID)).toEqual(['tab-button-home', 'tab-button-chat']);
  });

  test('on a Kerja module screen the rail marks Kerja and a tab returns to that tab', async () => {
    await render(
      <SafeAreaProvider initialMetrics={metrics}>
        <NavRail tab="work" />
      </SafeAreaProvider>,
    );
    expect(screen.getByTestId('tab-button-work').props.accessibilityState.selected).toBe(true);
    expect(screen.getByTestId('tab-button-chat').props.accessibilityState.selected).toBe(false);
    await act(async () => fireEvent.press(screen.getByTestId('tab-button-chat')));
    expect(mockDismissTo).toHaveBeenLastCalledWith('/');
    await act(async () => fireEvent.press(screen.getByTestId('tab-button-tasks')));
    expect(mockDismissTo).toHaveBeenLastCalledWith('/tasks');
  });

  test('a Kerja module gets the rail beside its stack on tablets only, and rotating never remounts the stack', async () => {
    let mounts = 0;
    function Stack() {
      useEffect(() => {
        mounts += 1;
      }, []);
      return <Text>stack</Text>;
    }
    const tree = () => (
      <SafeAreaProvider initialMetrics={metrics}>
        <RailFrame tab="work">
          <Stack />
        </RailFrame>
      </SafeAreaProvider>
    );
    mockWindow = 'compact';
    const view = await render(tree());
    expect(screen.queryByTestId('navigation-rail')).toBeNull();
    mockWindow = 'medium';
    await view.rerender(tree());
    expect(screen.getByTestId('tab-button-work').props.accessibilityState.selected).toBe(true);
    mockWindow = 'compact';
    await view.rerender(tree());
    expect(screen.queryByTestId('navigation-rail')).toBeNull();
    expect(mounts).toBe(1);
  });

  test('the rail is 88 dp plus the side inset and clears the status bar and the gesture area', async () => {
    await render(rail());
    const style = flat('navigation-rail');
    expect(railWidth).toBe(88);
    expect(style.width).toBe(88 + 20);
    expect(style.paddingLeft).toBe(20);
    expect(style.paddingTop).toBe(24 + 14);
    expect(style.paddingBottom).toBe(16 + 24);
  });
});
