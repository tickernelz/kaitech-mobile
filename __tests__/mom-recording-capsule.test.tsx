import { StyleSheet, type ViewStyle } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { RecordingCapsule } from '../src/features/mom/RecordingCapsule';
import { capsuleHeightFallback, setCapsuleRoom, setThreadOverlap } from '../src/layout/capsuleRoom';
import { tabBarCover } from '../src/layout/tabBar';
import '../src/i18n';

type Phase = 'recording' | 'paused' | 'saving';

const mockPush = jest.fn();
const mockClock = jest.fn((_active: boolean, _bars?: number, _everyMs?: number) => ({ durationMs: 65_000, levels: [] as number[] }));
let mockPathname = '/';
let mockKeyboardVisible = false;
let mockWindowClass: 'compact' | 'medium' | 'expanded' = 'compact';
let mockUndo: { id: number; label: string; failed: boolean; notice: boolean } | null = null;
let mockUndoHeight = 48;
let mockRecording: { phase: Phase; account: string; title: string; durationMs: number } | null = null;

jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }), usePathname: () => mockPathname }));
jest.mock('react-native-keyboard-controller', () => ({
  useKeyboardState: (pick: (state: { isVisible: boolean; height: number }) => unknown) => pick({ isVisible: mockKeyboardVisible, height: 0 }),
}));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('expo-sqlite/kv-store', () => ({ getItemSync: () => null, setItemSync: jest.fn(), removeItemSync: jest.fn() }));
jest.mock('react-native-reanimated', () => {
  const { View } = jest.requireActual('react-native');
  const chain = (): unknown => new Proxy(() => undefined, { get: () => chain(), apply: () => chain() });
  const known = {
    __esModule: true,
    default: { View, createAnimatedComponent: (component: unknown) => component },
    useReducedMotion: () => true,
    useSharedValue: (value: unknown) => ({ get: () => value, set: () => undefined }),
    useAnimatedStyle: (style: () => object) => style(),
    withTiming: (value: unknown) => value,
    withSpring: (value: unknown) => value,
  };
  return new Proxy(known, { get: (target, key) => (key in target ? target[key as keyof typeof target] : chain()) });
});
jest.mock('react-native-worklets', () => ({ scheduleOnRN: (fn: (...args: unknown[]) => void, ...args: unknown[]) => fn(...args) }));
jest.mock('../src/layout/NavRail', () => ({ NavRail: () => null, railWidth: 88 }));
jest.mock('../src/features/chat/selection', () => ({ useSelectedChannel: () => null }));
jest.mock('../src/layout/windowClass', () => ({
  compactHeight: 480,
  largeFontScale: 1.5,
  listPaneWidth: 360,
  readableWidth: 720,
  useLargeText: () => false,
  useWindowClass: () => ({ windowClass: mockWindowClass, width: mockWindowClass === 'compact' ? 390 : mockWindowClass === 'medium' ? 700 : 1000, height: 800, landscape: mockWindowClass !== 'compact', short: false }),
  windowClassFor: (width: number) => (width < 600 ? 'compact' : width < 840 ? 'medium' : 'expanded'),
}));
jest.mock('../src/ui/undo', () => ({ useUndo: () => mockUndo, useUndoBarHeight: () => mockUndoHeight }));
jest.mock('../src/auth/session', () => ({ useSession: () => ({ activeId: 'acc-1' }) }));
jest.mock('../src/features/mom/recorder', () => ({
  clock: (ms: number) => {
    const total = Math.max(0, Math.floor(ms / 1000));
    const two = (value: number) => String(value).padStart(2, '0');
    return `${two(Math.floor(total / 3600))}:${two(Math.floor(total / 60) % 60)}:${two(total % 60)}`;
  },
  useRecorderClock: (active: boolean, bars?: number, everyMs?: number) => mockClock(active, bars, everyMs),
  useRecording: () => mockRecording,
}));

beforeEach(() => {
  mockPush.mockClear();
  setCapsuleRoom({ shown: false, bottom: 0, height: capsuleHeightFallback });
  setThreadOverlap(9, {}, null);
  mockClock.mockClear();
  mockPathname = '/';
  mockKeyboardVisible = false;
  mockWindowClass = 'compact';
  mockUndo = null;
  mockUndoHeight = 48;
  mockRecording = { phase: 'recording', account: 'acc-1', title: 'Weekly sync', durationMs: 120_000 };
});

function wrapStyle(): ViewStyle {
  return StyleSheet.flatten(screen.getByTestId('recording-capsule-wrap').props.style) as ViewStyle;
}

describe('RecordingCapsule', () => {
  it('shows the title and live clock while recording and opens the recorder on tap', async () => {
    await render(<RecordingCapsule />);
    expect(screen.getByText('Weekly sync')).toBeTruthy();
    expect(screen.getByText('Recording · 00:01:05')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('recording-capsule'));
    expect(mockPush).toHaveBeenCalledWith('/mom/record');
  });

  it('shows the frozen clock while paused', async () => {
    mockRecording = { phase: 'paused', account: 'acc-1', title: 'Weekly sync', durationMs: 120_000 };
    await render(<RecordingCapsule />);
    expect(screen.getByText('Paused · 00:02:00')).toBeTruthy();
  });

  it('is gone with no recording, while saving, and once discarded', async () => {
    mockRecording = null;
    const view = await render(<RecordingCapsule />);
    expect(screen.queryByTestId('recording-capsule')).toBeNull();
    mockRecording = { phase: 'saving', account: 'acc-1', title: 'Weekly sync', durationMs: 120_000 };
    await view.rerender(<RecordingCapsule />);
    expect(screen.queryByTestId('recording-capsule')).toBeNull();
    mockRecording = null;
    await view.rerender(<RecordingCapsule />);
    expect(screen.queryByTestId('recording-capsule')).toBeNull();
  });

  it('stays off the recorder screen itself', async () => {
    mockPathname = '/mom/record';
    await render(<RecordingCapsule />);
    expect(screen.queryByTestId('recording-capsule')).toBeNull();
  });

  it('never shows another account recording', async () => {
    mockRecording = { phase: 'recording', account: 'acc-2', title: 'Weekly sync', durationMs: 0 };
    await render(<RecordingCapsule />);
    expect(screen.queryByTestId('recording-capsule')).toBeNull();
  });

  it('steps aside while the keyboard is up', async () => {
    mockKeyboardVisible = true;
    await render(<RecordingCapsule />);
    expect(screen.queryByTestId('recording-capsule')).toBeNull();
  });

  it('carries a spoken label with title and status and a 44 dp plus touch target', async () => {
    await render(<RecordingCapsule />);
    const capsule = screen.getByTestId('recording-capsule');
    expect(capsule.props.accessibilityRole).toBe('button');
    expect(capsule.props.accessibilityLabel).toBe('Open the recorder, Weekly sync, Recording · 00:01:05');
    const given = capsule.props.style as ((state: { pressed: boolean }) => unknown) | object;
    const resolved = typeof given === 'function' ? given({ pressed: false }) : given;
    const style = StyleSheet.flatten(resolved as ViewStyle);
    expect(style?.minHeight ?? 0).toBeGreaterThanOrEqual(44);
  });

  it('runs the recorder clock once a second only while shown and recording', async () => {
    await render(<RecordingCapsule />);
    expect(mockClock).toHaveBeenLastCalledWith(true, 1, 1000);
  });

  it('stops the recorder clock while hidden or paused', async () => {
    mockKeyboardVisible = true;
    const view = await render(<RecordingCapsule />);
    expect(mockClock).toHaveBeenLastCalledWith(false, 1, 1000);
    mockKeyboardVisible = false;
    mockRecording = { phase: 'paused', account: 'acc-1', title: 'Weekly sync', durationMs: 120_000 };
    await view.rerender(<RecordingCapsule />);
    expect(mockClock).toHaveBeenLastCalledWith(false, 1, 1000);
    mockPathname = '/mom/record';
    mockRecording = { phase: 'recording', account: 'acc-1', title: 'Weekly sync', durationMs: 0 };
    await view.rerender(<RecordingCapsule />);
    expect(mockClock).toHaveBeenLastCalledWith(false, 1, 1000);
  });

  it('sits above the tab bar on compact windows', async () => {
    await render(<RecordingCapsule />);
    expect(wrapStyle().bottom).toBe(tabBarCover(0) + 8);
  });

  it.each(['medium', 'expanded'] as const)('sits above the composer fallback on %s chat threads', async (windowClass) => {
    mockWindowClass = windowClass;
    mockPathname = '/chat/9';
    await render(<RecordingCapsule />);
    const style = wrapStyle();
    expect(style.bottom).toBe(8 + 8 + 44 + 8);
    expect(style.paddingLeft).toBe(16);
  });

  it('follows the measured composer overlap in a chat thread', async () => {
    mockPathname = '/chat/9';
    setThreadOverlap(9, {}, 128);
    await render(<RecordingCapsule />);
    expect(wrapStyle().bottom).toBe(136);
  });

  it('sits above the safe area on a pushed screen', async () => {
    mockPathname = '/mom/list/recordings';
    await render(<RecordingCapsule />);
    expect(wrapStyle().bottom).toBe(8);
  });

  it.each(['medium', 'expanded'] as const)('clears the navigation rail on %s tab screens', async (windowClass) => {
    mockWindowClass = windowClass;
    mockPathname = '/';
    await render(<RecordingCapsule />);
    const style = wrapStyle();
    expect(style.bottom).toBe(80);
    expect(style.paddingLeft).toBe(104);
  });

  it.each(['medium', 'expanded'] as const)('clears the rail on %s Kerja module screens, which carry the rail too', async (windowClass) => {
    mockWindowClass = windowClass;
    mockPathname = '/approvals';
    await render(<RecordingCapsule />);
    expect(wrapStyle().paddingLeft).toBe(104);
    mockPathname = '/call/9';
    await render(<RecordingCapsule />);
    expect(wrapStyle().paddingLeft).toBe(16);
  });

  it.each(['compact', 'medium', 'expanded'] as const)('rises above the call pill on %s call screens', async (windowClass) => {
    mockWindowClass = windowClass;
    mockPathname = '/call/9';
    await render(<RecordingCapsule />);
    const style = wrapStyle();
    expect(style.bottom).toBe(96);
    expect(style.bottom as number).toBeGreaterThanOrEqual(88);
  });

  it('lifts by the measured undo bar height while the undo bar shows', async () => {
    mockUndo = { id: 1, label: 'Archived', failed: false, notice: false };
    mockUndoHeight = 72;
    await render(<RecordingCapsule />);
    expect(wrapStyle().bottom).toBe(tabBarCover(0) + 8 + 72 + 8);
  });
});
