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
let mockUploads: { state: string }[] = [];
let mockProgrammes: { id: number }[] | undefined = undefined;
jest.mock('../src/features/mom/uploads', () => ({ useUploads: () => mockUploads }));
let mockMail: { mailboxes: { unread: number }[] } | undefined = undefined;
let mockApprovals: unknown = undefined;
let mockContracts: unknown = undefined;
let mockAttendanceError: unknown = undefined;
jest.mock('../src/api/resource', () => ({
  useResource: (path: string | null) => ({
    data: path === 'discovery.programmes' ? mockProgrammes : path === 'approvals.waiting.all' ? mockApprovals : path === 'email.mailboxes' ? mockMail : path === 'contracts.list' ? mockContracts : undefined,
    error: path === 'attendance.today' ? mockAttendanceError : undefined,
    refresh: async () => undefined,
  }),
}));
let mockWindow: 'compact' | 'expanded' = 'compact';
jest.mock('../src/layout/windowClass', () => ({ ...jest.requireActual('../src/layout/windowClass'), useWindowClass: () => ({ windowClass: mockWindow, width: mockWindow === 'compact' ? 360 : 1192, height: 800, landscape: mockWindow !== 'compact', short: false }) }));
jest.mock('../src/features/discovery/store', () => ({ useLastProgramme: () => 5 }));
jest.mock('../src/features/client/ClientHome', () => ({ ClientHome: () => {
  const { Text } = require('react-native');
  return <Text testID="client-home">client</Text>;
} }));
jest.mock('../src/features/home/TeamHome', () => ({ TeamHome: () => {
  const { Text } = require('react-native');
  return <Text testID="team-home">team</Text>;
} }));

require('../src/i18n');
const { WorkScreen, tileLabel } = require('../src/features/work/WorkScreen') as typeof import('../src/features/work/WorkScreen');
const HomeTab = (require('../src/app/(tabs)/home') as { default: () => React.JSX.Element }).default;
const ActivityRoute = (require('../src/app/activity') as { default: () => React.JSX.Element }).default;

const metrics = { frame: { x: 0, y: 0, width: 360, height: 800 }, insets: { top: 24, left: 0, right: 0, bottom: 16 } };
const framed = (element: React.ReactNode) => <SafeAreaProvider initialMetrics={metrics}>{element}</SafeAreaProvider>;

beforeEach(() => {
  mockWindow = 'compact';
  mockPush.mockClear();
  mockRecording = null;
  mockCaps = ['team'];
  mockUploads = [];
  mockProgrammes = undefined;
  mockMail = undefined;
  mockApprovals = undefined;
  mockContracts = undefined;
  mockAttendanceError = undefined;
});

describe('Kerja on a tablet (figcraft Tablet · Kerja)', () => {
  test('groups sit side by side, each tile 132 dp with a 60 dp glyph and its label on one line, still opening its module', async () => {
    mockWindow = 'expanded';
    mockApprovals = { sources: [{ key: 'leave', label: 'Leave' }], waiting: 0, items: [], next: null };
    await render(framed(<WorkScreen />));
    expect(StyleSheet.flatten(screen.getByTestId('work-hub').props.contentContainerStyle)).toMatchObject({ flexDirection: 'row', flexWrap: 'wrap', padding: 32 });
    expect(StyleSheet.flatten(screen.getByTestId('work-approvals').props.style)).toMatchObject({ width: 132 });
    expect(StyleSheet.flatten(screen.getByTestId('work-approvals-glyph').props.style)).toMatchObject({ width: 60, height: 60 });
    expect(screen.getByTestId('work-approvals-label').props.numberOfLines).toBe(1);
    await fireEvent.press(screen.getByTestId('work-files'));
    expect(mockPush).toHaveBeenLastCalledWith('/files');
  });
});

describe('Kerja hub', () => {
  test('opens MoM and Discovery as their own screens', async () => {
    await render(framed(<WorkScreen />));
    await act(async () => fireEvent.press(screen.getByTestId('work-mom')));
    expect(mockPush).toHaveBeenLastCalledWith('/mom');
    await act(async () => fireEvent.press(screen.getByTestId('work-discovery')));
    expect(mockPush).toHaveBeenLastCalledWith('/discovery');
  });

  test('Check-in and Time off stay when the server refuses or cannot be reached, and go only where it has no attendance', async () => {
    const { ApiError } = jest.requireActual('../src/api/odoo') as typeof import('../src/api/odoo');
    const tiles = () => [screen.queryByTestId('work-attendance'), screen.queryByTestId('work-leave')].map(Boolean);
    const view = await render(framed(<WorkScreen />));
    expect(tiles()).toEqual([false, false]);
    for (const [error, shown] of [[new ApiError('employee_missing', 409), true], [new ApiError('server', 502), true], [new ApiError('unknown', 404), false]] as const) {
      mockAttendanceError = error;
      await view.rerender(framed(<WorkScreen />));
      expect(tiles()).toEqual([shown, shown]);
    }
    mockAttendanceError = new ApiError('employee_missing', 409);
    await view.rerender(framed(<WorkScreen />));
    await act(async () => fireEvent.press(screen.getByTestId('work-leave')));
    expect(mockPush).toHaveBeenLastCalledWith('/leave');
  });

  test('opens Files, Calendar and Tables', async () => {
    await render(framed(<WorkScreen />));
    for (const [key, href] of [['files', '/files'], ['calendar', '/calendar'], ['tables', '/tables'], ['flows', '/program/flows']]) {
      await act(async () => fireEvent.press(screen.getByTestId(`work-${key}`)));
      expect(mockPush).toHaveBeenLastCalledWith(href);
    }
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

  test('Recordings counts uploads still on their way and the recording this account is making', async () => {
    mockUploads = [{ state: 'sending' }, { state: 'waiting' }, { state: 'done' }, { state: 'failed' }];
    mockRecording = { account: 'u1_a' };
    await render(framed(<WorkScreen />));
    expect(screen.getByTestId('work-recordings')).toHaveTextContent('3', { exact: false });
    await act(async () => fireEvent.press(screen.getByTestId('work-recordings')));
    expect(mockPush).toHaveBeenLastCalledWith('/mom/list/recordings');
  });

  test('Documents opens the last programme used, and is hidden until a programme exists', async () => {
    const view = await render(framed(<WorkScreen />));
    expect(screen.queryByTestId('work-documents')).toBeNull();
    mockProgrammes = [{ id: 4 }, { id: 5 }];
    await view.rerender(framed(<WorkScreen />));
    await act(async () => fireEvent.press(screen.getByTestId('work-documents')));
    expect(mockPush).toHaveBeenLastCalledWith({ pathname: '/program/[id]/documents', params: { id: '5' } });
  });

  test('Email counts unread mail across the mailboxes this person reads, and opens Email', async () => {
    const view = await render(framed(<WorkScreen />));
    expect(screen.getByTestId('work-email')).not.toHaveTextContent('0', { exact: false });
    mockMail = { mailboxes: [{ unread: 2 }, { unread: 1 }] };
    await view.rerender(framed(<WorkScreen />));
    expect(screen.getByTestId('work-email')).toHaveTextContent('3', { exact: false });
    expect(screen.getByTestId('work-email').props.accessibilityLabel).toBe('Email, 3 unread');
    await act(async () => fireEvent.press(screen.getByTestId('work-email')));
    expect(mockPush).toHaveBeenLastCalledWith('/email');
  });

  test('Approvals sits under Attendance with its waiting count, and is absent when the server has no approval source', async () => {
    const view = await render(framed(<WorkScreen />));
    expect(screen.queryByTestId('work-approvals')).toBeNull();
    mockApprovals = { sources: [], waiting: 0, items: [], next: null };
    await view.rerender(framed(<WorkScreen />));
    expect(screen.queryByTestId('work-approvals')).toBeNull();
    mockApprovals = { sources: [{ key: 'leave', label: 'Leave' }], waiting: 2, items: [], next: null };
    await view.rerender(framed(<WorkScreen />));
    const tile = screen.getByTestId('work-approvals');
    expect(tile).toHaveTextContent('2', { exact: false });
    expect(tile.props.accessibilityLabel).toBe('Approvals, 2 waiting');
    expect(screen.getByText('Attendance')).toBeTruthy();
    await act(async () => fireEvent.press(tile));
    expect(mockPush).toHaveBeenLastCalledWith('/approvals');
  });

  test('Contracts sits under Attendance once the server answers, counts what waits for a signature, and opens the list', async () => {
    const view = await render(framed(<WorkScreen />));
    expect(screen.queryByTestId('work-contracts')).toBeNull();
    mockContracts = { needsAction: [], history: [{ id: 1 }] };
    await view.rerender(framed(<WorkScreen />));
    expect(screen.getByTestId('work-contracts').props.accessibilityLabel).toBe('Contracts');
    mockContracts = { needsAction: [{ id: 2 }], history: [] };
    await view.rerender(framed(<WorkScreen />));
    const tile = screen.getByTestId('work-contracts');
    expect(tile).toHaveTextContent('1', { exact: false });
    expect(tile.props.accessibilityLabel).toBe('Contracts, 1 to sign');
    expect(screen.getByText('Attendance')).toBeTruthy();
    await act(async () => fireEvent.press(tile));
    expect(mockPush).toHaveBeenLastCalledWith('/contracts');
  });

  test('KaiSpace sits with meetings for team accounts and opens the lobby', async () => {
    await render(framed(<WorkScreen />));
    expect(screen.getByTestId('work-kaispace').props.accessibilityLabel).toBe('KaiSpace');
    await act(async () => fireEvent.press(screen.getByTestId('work-kaispace')));
    expect(mockPush).toHaveBeenCalledWith('/kaispace');
  });

  test('an account without team access does not see KaiSpace', async () => {
    mockCaps = [];
    await render(framed(<WorkScreen />));
    expect(screen.queryByTestId('work-kaispace')).toBeNull();
  });

  test('a chat-only account never asks for contracts', async () => {
    mockCaps = [];
    const paths: (string | null)[] = [];
    const resource = jest.requireMock('../src/api/resource') as { useResource: (path: string | null) => unknown };
    const spy = jest.spyOn(resource, 'useResource').mockImplementation((path: string | null) => {
      paths.push(path);
      return { data: undefined, refresh: async () => undefined };
    });
    await render(framed(<WorkScreen />));
    expect(paths).not.toContain('contracts.list');
    spy.mockRestore();
  });

  test('every module is a labelled button at least 48 dp tall', async () => {
    mockProgrammes = [{ id: 5 }];
    await render(framed(<WorkScreen />));
    for (const key of ['record', 'mom', 'recordings', 'calendar', 'email', 'kaispace', 'files', 'documents', 'flows', 'tables', 'discovery']) {
      const tile = screen.getByTestId(`work-${key}`);
      expect(tile.props.accessibilityRole).toBe('button');
      expect(tile.props.accessibilityLabel).toBeTruthy();
      expect(StyleSheet.flatten(tile.props.style).minHeight).toBeGreaterThanOrEqual(48);
    }
  });

  test('a tile label breaks only between words and, at large font sizes, shrinks back to its normal size instead of splitting a word', async () => {
    expect(tileLabel('Persetujuan')).toBe('Persetujuan');
    expect(tileLabel(' Files  and data ')).toBe('Files\nand data');
    expect(tileLabel('Rapat dan email')).toBe('Rapat\ndan email');
    mockProgrammes = [{ id: 5 }];
    mockApprovals = { sources: [{ key: 'leave', label: 'Leave' }], waiting: 3, items: [], next: null };
    mockContracts = { needsAction: [], history: [] };
    await render(framed(<WorkScreen />));
    const labels = screen.getAllByTestId(/^work-.+-label$/);
    expect(labels.map((label) => label.props.testID)).toEqual(expect.arrayContaining(['work-approvals-label', 'work-contracts-label', 'work-recordings-label', 'work-documents-label']));
    for (const label of labels) {
      const lines = String(label.props.children).split('\n');
      expect(label.props.numberOfLines).toBe(lines.length);
      expect(lines.length).toBeLessThanOrEqual(2);
      expect(label.props.adjustsFontSizeToFit).toBe(true);
      expect(label.props.maxFontSizeMultiplier * label.props.minimumFontScale).toBeLessThanOrEqual(1);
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
