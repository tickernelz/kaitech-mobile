import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

const mockPush = jest.fn();
let mockRecording: { account: string } | null = null;
let mockCaps: string[] = ['team'];

jest.mock('expo-sqlite/kv-store', () => ({ getItemSync: () => null, setItemSync: () => undefined, removeItemSync: () => undefined }));
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, back: jest.fn(), canGoBack: () => false, replace: jest.fn() }),
  Redirect: ({ href }: { href: string }) => {
    const { Text } = require('react-native');
    return <Text testID="redirect">{href}</Text>;
  },
}));
jest.mock('../src/auth/session', () => ({ ...jest.requireActual('../src/auth/session'), useSession: () => ({ active: { id: 'u1_a', name: 'Dewi', partnerId: 3 } }) }));
jest.mock('../src/auth/useAccess', () => ({ useCan: (capability: string) => mockCaps.includes(capability), useAccess: () => ({ role: null, capabilities: mockCaps }) }));
jest.mock('../src/features/mom/recorder', () => ({ useRecording: () => mockRecording }));
jest.mock('../src/screens/HeaderActions', () => ({ HeaderActions: () => null }));
jest.mock('../src/features/client/ClientHome', () => ({ ClientHome: () => {
  const { Text } = require('react-native');
  return <Text testID="client-home">client</Text>;
} }));
jest.mock('../src/features/home/TeamHome', () => ({ TeamHome: () => {
  const { Text } = require('react-native');
  return <Text testID="team-home">team</Text>;
} }));

require('../src/i18n');
const { WorkScreen } = require('../src/features/work/WorkScreen') as typeof import('../src/features/work/WorkScreen');
const HomeTab = (require('../src/app/(tabs)/home') as { default: () => React.JSX.Element }).default;
const ActivityRoute = (require('../src/app/activity') as { default: () => React.JSX.Element }).default;

const metrics = { frame: { x: 0, y: 0, width: 360, height: 800 }, insets: { top: 24, left: 0, right: 0, bottom: 16 } };
const framed = (element: React.ReactNode) => <SafeAreaProvider initialMetrics={metrics}>{element}</SafeAreaProvider>;

beforeEach(() => {
  mockPush.mockClear();
  mockRecording = null;
  mockCaps = ['team'];
});

describe('Kerja hub', () => {
  test('opens MoM and Discovery as their own screens', async () => {
    await render(framed(<WorkScreen />));
    await act(async () => fireEvent.press(screen.getByTestId('work-mom')));
    expect(mockPush).toHaveBeenLastCalledWith('/mom');
    await act(async () => fireEvent.press(screen.getByTestId('work-discovery')));
    expect(mockPush).toHaveBeenLastCalledWith('/discovery');
  });

  test('Record starts a new meeting, or returns to the recording this account is making', async () => {
    const view = await render(framed(<WorkScreen />));
    await act(async () => fireEvent.press(screen.getByTestId('work-record')));
    expect(mockPush).toHaveBeenLastCalledWith('/mom/new');
    mockRecording = { account: 'u1_a' };
    await view.rerender(framed(<WorkScreen />));
    await act(async () => fireEvent.press(screen.getByTestId('work-record')));
    expect(mockPush).toHaveBeenLastCalledWith('/mom/record');
    mockRecording = { account: 'u2_b' };
    await view.rerender(framed(<WorkScreen />));
    await act(async () => fireEvent.press(screen.getByTestId('work-record')));
    expect(mockPush).toHaveBeenLastCalledWith('/mom/new');
  });

  test('every module is a labelled button at least 48 dp tall', async () => {
    await render(framed(<WorkScreen />));
    for (const key of ['record', 'mom', 'discovery']) {
      const tile = screen.getByTestId(`work-${key}`);
      expect(tile.props.accessibilityRole).toBe('button');
      expect(tile.props.accessibilityLabel).toBeTruthy();
      expect(StyleSheet.flatten(tile.props.style).minHeight).toBeGreaterThanOrEqual(48);
    }
  });
});

describe('routes behind the new tabs', () => {
  test('the old Activity route lands on Tugas', async () => {
    await render(<ActivityRoute />);
    expect(screen.getByTestId('redirect').props.children).toBe('/tasks');
  });

  test('Beranda shows a client their home, a team member what waits on them, and sends anyone else to Chat', async () => {
    mockCaps = ['client.home'];
    const view = await render(<HomeTab />);
    expect(screen.getByTestId('client-home')).toBeTruthy();
    mockCaps = ['team'];
    await view.rerender(<HomeTab />);
    expect(screen.getByTestId('team-home')).toBeTruthy();
    mockCaps = [];
    await view.rerender(<HomeTab />);
    expect(screen.getByTestId('redirect').props.children).toBe('/');
  });
});
