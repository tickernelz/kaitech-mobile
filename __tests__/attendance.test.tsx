import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

jest.mock('../src/theme/reduceMotion', () => ({ useReduceMotion: () => true }));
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
jest.mock('expo-sqlite/kv-store', () => ({ getItemSync: () => null, setItemSync: () => undefined, removeItemSync: () => undefined, getAllKeysSync: () => [] }));
jest.mock('expo-network', () => require('./fixtures/network').expoNetwork);
jest.mock('expo-crypto', () => ({ randomUUID: () => 'key-0000-0000-0000-0001' }));
const mockPush = jest.fn();
const mockBack = jest.fn();
const mockNavigate = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, navigate: mockNavigate, back: mockBack, canGoBack: () => true, replace: jest.fn() }),
  useFocusEffect: (effect: () => void) => require('react').useEffect(effect, [effect]),
}));
let mockWindow: 'expanded' | null = null;
jest.mock('../src/layout/windowClass', () => {
  const actual = jest.requireActual('../src/layout/windowClass');
  return { ...actual, useWindowClass: () => (mockWindow ? { windowClass: mockWindow, width: 1192, height: 772, landscape: true, short: false } : actual.useWindowClass()) };
});
const mockAccount = { id: 'u1_a', name: 'Rian Hakim', partnerId: 3, userId: 9, origin: 'https://a.test', db: 'lab0' };
jest.mock('../src/auth/session', () => ({ ...jest.requireActual('../src/auth/session'), useSession: () => ({ active: mockAccount }) }));
const mockBearer = jest.fn();
const mockForm = jest.fn();
jest.mock('../src/api/odoo', () => ({
  ...jest.requireActual('../src/api/odoo'),
  bearer: (...args: unknown[]) => mockBearer(...args),
  bearerForm: (...args: unknown[]) => mockForm(...args),
}));
const mockData: Record<string, unknown> = {};
const mockInvalidate = jest.fn();
jest.mock('../src/api/resource', () => ({
  useResource: (path: string | null) => ({ data: path ? mockData[path] : undefined, loading: false, error: path ? mockData[`${path}:error`] : undefined, refresh: async () => undefined, key: path }),
  invalidate: (...args: unknown[]) => mockInvalidate(...args),
  peek: (_account: unknown, path: string) => mockData[path],
}));
const mockFix = jest.fn();
jest.mock('../src/features/attendance/position', () => ({ readFix: (ask: boolean) => mockFix(ask) }));
const mockInform = jest.fn(async () => undefined);
const mockConfirm = jest.fn(async () => true);
jest.mock('../src/ui/dialog', () => ({
  ...jest.requireActual('../src/ui/dialog'),
  inform: (...args: unknown[]) => mockInform(...(args as [])),
  confirm: (...args: unknown[]) => mockConfirm(...(args as [])),
}));
const mockNotice = jest.fn();
jest.mock('../src/ui/undo', () => ({ ...jest.requireActual('../src/ui/undo'), showNotice: (label: string) => mockNotice(label) }));
const mockShare = jest.fn();
const mockForget = jest.fn();
jest.mock('../src/features/attendance/face', () => ({
  ...jest.requireActual('../src/features/attendance/face'),
  personShare: (uri: string) => mockShare(uri),
  forget: (uri: string) => mockForget(uri),
  shrink: async () => ({ uri: 'file:///cache/small.jpg', size: 120_000 }),
}));
const mockTake = jest.fn();
jest.mock('expo-camera', () => {
  const { View } = require('react-native');
  const { forwardRef, useEffect, useImperativeHandle } = require('react');
  const CameraView = forwardRef(function CameraView({ onCameraReady, testID }: { onCameraReady?: () => void; testID?: string }, ref: unknown) {
    useImperativeHandle(ref, () => ({ takePictureAsync: (options: unknown) => mockTake(options) }));
    useEffect(() => onCameraReady?.(), [onCameraReady]);
    return <View testID={testID} />;
  });
  return { CameraView, useCameraPermissions: () => [{ granted: true, canAskAgain: true, status: 'granted' }, jest.fn()] };
});

require('../src/i18n');
const { ApiError } = jest.requireActual('../src/api/odoo') as typeof import('../src/api/odoo');
const api = require('../src/features/attendance/api') as typeof import('../src/features/attendance/api');
const store = require('../src/features/attendance/store') as typeof import('../src/features/attendance/store');
const { AttendanceScreen } = require('../src/features/attendance/AttendanceScreen') as typeof import('../src/features/attendance/AttendanceScreen');
const { FaceCameraScreen } = require('../src/features/attendance/FaceCameraScreen') as typeof import('../src/features/attendance/FaceCameraScreen');
const { HistoryScreen, shownDays, tally } = require('../src/features/attendance/HistoryScreen') as typeof import('../src/features/attendance/HistoryScreen');
const { AttendanceCard, cardView } = require('../src/features/attendance/AttendanceCard') as typeof import('../src/features/attendance/AttendanceCard');
const { composeReason } = require('../src/features/attendance/CorrectionSheet') as typeof import('../src/features/attendance/CorrectionSheet');
const i18n = require('../src/i18n').default as typeof import('../src/i18n').default;

const metrics = { frame: { x: 0, y: 0, width: 360, height: 800 }, insets: { top: 24, left: 0, right: 0, bottom: 16 } };
const framed = (element: React.ReactNode) => <SafeAreaProvider initialMetrics={metrics}>{element}</SafeAreaProvider>;

const attendance = (over: Record<string, unknown> = {}) => ({
  id: 41,
  check_in: '2026-12-07 01:14:00',
  check_out: null,
  worked_hours: 0,
  late_minutes: 0,
  in_site: { id: 1, name: 'Menteng office' },
  in_distance_m: 38,
  out_site: null,
  out_distance_m: null,
  from_correction: false,
  review: 'none',
  ...over,
});
const correction = (over: Record<string, unknown> = {}) => ({
  id: 7,
  direction: 'in',
  requested_at: '2026-12-07 01:20:00',
  reason: 'Working at a client site',
  state: 'pending',
  location: null,
  approvers: [{ user_id: 12, name: 'Andi Wijaya' }],
  decided_by: null,
  decided_at: null,
  refuse_reason: null,
  attendance_id: 41,
  ...over,
});
const rawToday = (over: Record<string, unknown> = {}) => ({
  server_time: '2026-12-07 01:12:00',
  tz: 'Asia/Jakarta',
  date: '2026-12-07',
  employee: { id: 5, name: 'Rian Hakim' },
  state: 'checked_out',
  next: 'in',
  today: [],
  shift: { name: 'Morning shift', start: '08:30', end: '17:30', tolerance_minutes: 10 },
  week: [
    { date: '2026-12-07', status: 'upcoming' },
    { date: '2026-12-08', status: 'upcoming' },
  ],
  sites: [{ id: 1, name: 'Menteng office', latitude: -6.2, longitude: 106.8, radius_m: 150 }],
  corrections: [],
  ...over,
});
const position = { latitude: -6.2, longitude: 106.8, accuracy: 12, mocked: false, fixedAt: '2026-12-07 01:11:58' };
const located = (over: Record<string, unknown> = {}) => ({
  verdict: 'inside',
  direction: 'in',
  site: { id: 1, name: 'Menteng office' },
  distance_m: 38,
  radius_m: 150,
  accuracy_m: 12,
  server_time: '2026-12-07 01:14:00',
  check_token: 'signed.token',
  expires_in: 180,
  ...over,
});

beforeEach(() => {
  for (const mock of [mockPush, mockBack, mockNavigate, mockBearer, mockForm, mockInvalidate, mockFix, mockInform, mockConfirm, mockNotice, mockShare, mockForget, mockTake]) mock.mockReset();
  mockConfirm.mockResolvedValue(true);
  for (const key of Object.keys(mockData)) delete mockData[key];
  store.spendCheck();
  store.markRecorded(null);
  mockWindow = null;
  void i18n.changeLanguage('en');
});

describe('attendance api', () => {
  test('today keeps the screen data, measures clock skew and drops rows it cannot read', () => {
    const today = api.todayFrom(rawToday({ today: [attendance(), { id: 'x' }], corrections: [correction(), correction({ state: 'odd' })], week: [{ date: '2026-12-07', status: 'late' }, { date: 'bad', status: 'late' }] }), api.utcMs('2026-12-07 01:11:00'));
    expect(today.skewMs).toBe(60_000);
    expect(today.today.map((one) => one.id)).toEqual([41]);
    expect(today.corrections.map((one) => one.approvers[0].name)).toEqual(['Andi Wijaya']);
    expect(today.week).toEqual([{ date: '2026-12-07', status: 'late' }]);
    expect(today.shift).toEqual({ name: 'Morning shift', start: '08:30', end: '17:30', tolerance: 10 });
    expect(() => api.todayFrom({ server_time: 'now' })).toThrow('attendance_shape');
  });

  test('a kept day counts as today only on its own date in the employee zone', () => {
    const today = api.todayFrom(rawToday(), api.utcMs('2026-12-07 01:12:00'));
    expect(api.isCurrent(today, api.utcMs('2026-12-07 16:59:00'))).toBe(true);
    expect(api.isCurrent(today, api.utcMs('2026-12-07 17:01:00'))).toBe(false);
  });

  test('a check token is kept only for a position inside the radius', () => {
    expect(api.locatedFrom(located()).token).toBe('signed.token');
    expect(api.locatedFrom(located({ verdict: 'outside', distance_m: 1400 }))).toMatchObject({ token: null, distance: 1400 });
    expect(() => api.locatedFrom(located({ verdict: 'somewhere' }))).toThrow('locate_shape');
  });

  test('locate sends the fix with its UTC time; the punch goes as multipart with token, direction and photo', async () => {
    mockBearer.mockResolvedValueOnce(located());
    await api.locate(mockAccount as never, position);
    expect(mockBearer).toHaveBeenLastCalledWith(mockAccount, '/kaitech_mobile/attendance/locate', { method: 'POST', body: { latitude: -6.2, longitude: 106.8, accuracy: 12, mocked: false, fixed_at: '2026-12-07 01:11:58' } });
    mockForm.mockResolvedValueOnce({ attendance: attendance(), state: 'checked_in', next: 'out' });
    const photo = { uri: 'file:///a.jpg', name: 'face.jpg', type: 'image/jpeg', size: 9 };
    expect((await api.punch(mockAccount as never, 'signed.token', 'in', photo)).next).toBe('out');
    expect(mockForm).toHaveBeenLastCalledWith(mockAccount, '/kaitech_mobile/attendance/punch', { check_token: 'signed.token', direction: 'in' }, [{ field: 'photo', file: photo }]);
    expect(api.utcStamp(api.utcMs('2026-12-07 01:11:58'))).toBe('2026-12-07 01:11:58');
  });

  test('a correction carries the position only when there is one', async () => {
    mockBearer.mockResolvedValue({ correction: correction(), replayed: false });
    await api.askCorrection(mockAccount as never, 'key-1', 'in', 'GPS', null);
    expect(mockBearer).toHaveBeenLastCalledWith(mockAccount, '/kaitech_mobile/attendance/corrections', { method: 'POST', body: { key: 'key-1', direction: 'in', reason: 'GPS' } });
    await api.askCorrection(mockAccount as never, 'key-2', 'out', 'GPS', position);
    expect(mockBearer.mock.calls[1][2].body).toMatchObject({ latitude: -6.2, longitude: 106.8, accuracy: 12, mocked: false });
    expect(composeReason('Working from home', '  ')).toBe('Working from home');
    expect(composeReason('Something else', 'x'.repeat(600))).toHaveLength(500);
  });
});

describe('home card', () => {
  const t = i18n.t.bind(i18n);
  test('reads not checked in, checked in, and a pending correction', () => {
    expect(cardView(api.todayFrom(rawToday()), t, 'en')).toMatchObject({ tone: 'warn', title: 'Not checked in yet', detail: 'Morning shift 08:30 · Menteng office' });
    expect(cardView(api.todayFrom(rawToday({ next: 'out', today: [attendance()] })), t, 'en')).toMatchObject({ tone: 'ok', title: 'Checked in at 08:14', detail: 'Earliest check-out 17:30' });
    expect(cardView(api.todayFrom(rawToday({ corrections: [correction()] })), t, 'en')).toMatchObject({ tone: 'warn', title: 'Correction awaits review' });
  });

  test('at large text the Check in button drops below, so the status and shift read whole instead of ending in an ellipsis', async () => {
    const dimensions = jest.spyOn(require('react-native/Libraries/Utilities/useWindowDimensions'), 'default');
    for (const [fontScale, lines, direction] of [
      [1, 1, 'row'],
      [1.3, 2, 'row'],
      [2, undefined, 'column'],
    ] as const) {
      dimensions.mockReturnValue({ width: 320, height: 640, scale: 2, fontScale });
      await render(framed(<AttendanceCard today={api.todayFrom(rawToday())} />));
      expect(screen.getByTestId('home-attendance-title').props.numberOfLines).toBe(lines);
      expect(StyleSheet.flatten(screen.getByTestId('home-attendance').props.style).flexDirection).toBe(direction);
    }
    dimensions.mockRestore();
  });
});

describe('Absen screen', () => {
  test('a fix inside the radius holds the token and opens the face camera', async () => {
    mockData[api.todayPath] = api.todayFrom(rawToday());
    mockFix.mockResolvedValue({ kind: 'fix', position });
    mockBearer.mockResolvedValue(located());
    await render(framed(<AttendanceScreen />));
    expect(await screen.findByText('Inside the office radius')).toBeTruthy();
    expect(mockFix).toHaveBeenCalledWith(false);
    await fireEvent.press(screen.getByTestId('attendance-punch'));
    await waitFor(() => expect(mockPush).toHaveBeenCalledWith('/attendance/photo'));
    expect(store.pendingCheck(mockAccount.id)?.token).toBe('signed.token');
    expect(mockBearer).toHaveBeenCalledTimes(1);
  });

  test('leaving Absen while the location is checked does not open the camera afterwards', async () => {
    mockData[api.todayPath] = api.todayFrom(rawToday());
    mockFix.mockResolvedValueOnce({ kind: 'denied' }).mockResolvedValueOnce({ kind: 'fix', position });
    let answer: (value: unknown) => void = () => undefined;
    mockBearer.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
    await render(framed(<AttendanceScreen />));
    await screen.findByText('Location not checked yet');
    await fireEvent.press(screen.getByTestId('attendance-punch'));
    await waitFor(() => expect(mockBearer).toHaveBeenCalledTimes(1));
    screen.unmount();
    answer(located());
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(mockPush).not.toHaveBeenCalled();
  });

  test('outside the radius shows the distance and sends a correction with the reason and position', async () => {
    mockData[api.todayPath] = api.todayFrom(rawToday());
    mockFix.mockResolvedValue({ kind: 'fix', position });
    mockBearer.mockResolvedValueOnce(located({ verdict: 'outside', distance_m: 1400, check_token: null })).mockResolvedValueOnce(located({ verdict: 'outside', distance_m: 1400, check_token: null }));
    await render(framed(<AttendanceScreen />));
    await screen.findByText('Outside the office radius');
    await fireEvent.press(screen.getByTestId('attendance-punch'));
    expect(await screen.findByText("You are 1.4 km from Menteng office. The radius is 150 m, so attendance isn't recorded yet.")).toBeTruthy();
    expect(mockPush).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByTestId('attendance-ask-correction'));
    await fireEvent.press(screen.getByTestId('attendance-correction-send'));
    expect(await screen.findByTestId('attendance-correction-reason-error')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('attendance-correction-reason'));
    await fireEvent.press(screen.getByTestId('attendance-reason-client'));
    await fireEvent.changeText(screen.getByTestId('attendance-correction-note'), 'Meeting at the client warehouse');
    mockBearer.mockResolvedValueOnce({ correction: correction(), replayed: false });
    await fireEvent.press(screen.getByTestId('attendance-correction-send'));
    await waitFor(() => expect(mockNotice).toHaveBeenCalledWith('Correction sent to Andi Wijaya'));
    expect(mockBearer).toHaveBeenLastCalledWith(mockAccount, '/kaitech_mobile/attendance/corrections', {
      method: 'POST',
      body: { key: 'key-0000-0000-0000-0001', direction: 'in', reason: 'Working at a client site: Meeting at the client warehouse', latitude: -6.2, longitude: 106.8, accuracy: 12, mocked: false },
    });
    expect(mockInvalidate).toHaveBeenCalledWith('u1_a:attendance.');
  });

  test('without location permission it offers a correction without a position', async () => {
    mockData[api.todayPath] = api.todayFrom(rawToday());
    mockFix.mockResolvedValueOnce({ kind: 'denied' }).mockResolvedValueOnce({ kind: 'denied' });
    await render(framed(<AttendanceScreen />));
    expect(await screen.findByText('Location not checked yet')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('attendance-punch'));
    expect(await screen.findByText("Location isn't allowed")).toBeTruthy();
    await fireEvent.press(screen.getByTestId('attendance-ask-correction'));
    await fireEvent.press(screen.getByTestId('attendance-correction-reason'));
    await fireEvent.press(screen.getByTestId('attendance-reason-gps'));
    mockBearer.mockResolvedValueOnce({ correction: correction({ approvers: [] }), replayed: false });
    await fireEvent.press(screen.getByTestId('attendance-correction-send'));
    await waitFor(() => expect(mockNotice).toHaveBeenCalledWith('Correction sent for review'));
    expect(mockBearer.mock.calls.at(-1)[2].body).toEqual({ key: 'key-0000-0000-0000-0001', direction: 'in', reason: 'GPS problem at the office' });
  });

  test('an account without an employee reads the server refusal as a settled state, with no retry that cannot help', async () => {
    mockData[`${api.todayPath}:error`] = new ApiError('employee_missing', 409);
    mockFix.mockResolvedValue({ kind: 'denied' });
    await render(framed(<AttendanceScreen />));
    expect(screen.getByTestId('attendance-empty')).toBeTruthy();
    expect(screen.getByText("This account isn't linked to an employee yet. Ask HR to link it.")).toBeTruthy();
    expect(screen.queryByText('Try again')).toBeNull();
    expect(mockFix).not.toHaveBeenCalled();
  });

  test('a pending correction can be taken back', async () => {
    mockData[api.todayPath] = api.todayFrom(rawToday({ corrections: [correction()] }));
    mockFix.mockResolvedValue({ kind: 'denied' });
    mockBearer.mockResolvedValue({ correction: correction({ state: 'withdrawn' }) });
    await render(framed(<AttendanceScreen />));
    await fireEvent.press(await screen.findByTestId('attendance-correction-7'));
    await waitFor(() => expect(mockBearer).toHaveBeenCalledWith(mockAccount, '/kaitech_mobile/attendance/corrections/7/withdraw', { method: 'POST', body: {} }));
    expect(mockNotice).toHaveBeenCalledWith('Correction taken back');
  });

  test('a recorded check-in shows its time, punctuality and the earliest check-out', async () => {
    mockData[api.todayPath] = api.todayFrom(rawToday({ next: 'out' }));
    mockFix.mockResolvedValue({ kind: 'denied' });
    store.markRecorded({ account: mockAccount.id, attendance: api.attendanceFrom(attendance({ late_minutes: 4 }))!, direction: 'in' });
    await render(framed(<AttendanceScreen />));
    expect(screen.getByText('Check-in recorded')).toBeTruthy();
    expect(screen.getByText('4 minutes late')).toBeTruthy();
    expect(screen.getByText('Menteng office · 38 m')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('attendance-done'));
    expect(mockNavigate).toHaveBeenCalledWith('/home');
  });
});

describe('Absen on a landscape tablet (figcraft Tablet · Absen)', () => {
  test('the punch sits in a 520 dp pane; Hari ini lists the facts and this week from the server, with History one tap away', async () => {
    mockWindow = 'expanded';
    mockFix.mockResolvedValue({ kind: 'denied' });
    mockData[api.todayPath] = api.todayFrom(rawToday({ week: [{ date: '2026-12-01', status: 'present' }, { date: '2026-12-07', status: 'upcoming' }] }));
    mockData[api.historyPath('2026-12-01', '2026-12-07')] = api.historyFrom({ days: [{ date: '2026-12-01', status: 'late', attendances: [attendance({ check_in: '2026-12-01 01:47:00', check_out: '2026-12-01 10:32:00' })], corrections: [] }] });
    await render(framed(<AttendanceScreen />));
    const pane = screen.getByTestId('attendance-punch-pane');
    expect(StyleSheet.flatten(pane.props.style).width).toBe(520);
    expect(StyleSheet.flatten(screen.getByTestId('attendance-ring').props.style).width).toBe(236);
    expect(screen.getByTestId('attendance-shift')).toHaveTextContent('Morning shift', { exact: false });
    expect(screen.getByTestId('history-day-2026-12-01')).toHaveTextContent('Late', { exact: false });
    expect(screen.queryByTestId('attendance-week')).toBeNull();
    fireEvent.press(screen.getByTestId('attendance-week-history'));
    expect(mockPush).toHaveBeenCalledWith('/attendance/history');
  });

  test('an empty week from the server shows no rows and no error', async () => {
    mockWindow = 'expanded';
    mockFix.mockResolvedValue({ kind: 'denied' });
    mockData[api.todayPath] = api.todayFrom(rawToday());
    mockData[api.historyPath('2026-12-07', '2026-12-07')] = [];
    await render(framed(<AttendanceScreen />));
    expect(screen.getByTestId('attendance-week-days').children).toHaveLength(0);
  });
});

describe('Face photo', () => {
  const hold = () => store.holdCheck({ account: mockAccount.id, token: 'signed.token', direction: 'in', site: { id: 1, name: 'Menteng office' }, distance: 38, until: Date.now() + 60_000 });

  test('a frame with almost no person is not sent and the file is deleted', async () => {
    hold();
    mockTake.mockResolvedValue({ uri: 'file:///cache/raw.jpg', width: 3000, height: 4000 });
    mockShare.mockResolvedValue(0.01);
    await render(framed(<FaceCameraScreen />));
    await fireEvent.press(screen.getByTestId('attendance-photo-take'));
    expect(await screen.findByText('No person in the photo. Place your face inside the outline and take it again.')).toBeTruthy();
    expect(mockForm).not.toHaveBeenCalled();
    expect(mockForget).toHaveBeenCalledWith('file:///cache/raw.jpg');
    expect(mockForget).toHaveBeenCalledWith('file:///cache/small.jpg');
  });

  test('a face photo records the attendance, spends the token and leaves no file behind', async () => {
    hold();
    mockTake.mockResolvedValue({ uri: 'file:///cache/raw.jpg', width: 3000, height: 4000 });
    mockShare.mockResolvedValue(null);
    mockForm.mockResolvedValue({ attendance: attendance(), state: 'checked_in', next: 'out' });
    await render(framed(<FaceCameraScreen />));
    await fireEvent.press(screen.getByTestId('attendance-photo-take'));
    await waitFor(() => expect(mockBack).toHaveBeenCalled());
    expect(mockForm).toHaveBeenCalledWith(mockAccount, '/kaitech_mobile/attendance/punch', { check_token: 'signed.token', direction: 'in' }, [{ field: 'photo', file: { uri: 'file:///cache/small.jpg', name: 'face.jpg', type: 'image/jpeg', size: 120_000 } }]);
    expect(store.pendingCheck(mockAccount.id)).toBeNull();
    expect(mockForget).toHaveBeenCalledWith('file:///cache/small.jpg');
  });

  test('a punch that lands after the camera was closed does not pop another screen', async () => {
    hold();
    mockTake.mockResolvedValue({ uri: 'file:///cache/raw.jpg', width: 300, height: 400 });
    mockShare.mockResolvedValue(0.4);
    let answer: (value: unknown) => void = () => undefined;
    mockForm.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
    await render(framed(<FaceCameraScreen />));
    await fireEvent.press(screen.getByTestId('attendance-photo-take'));
    await waitFor(() => expect(mockForm).toHaveBeenCalledTimes(1));
    screen.unmount();
    answer({ attendance: attendance(), state: 'checked_in', next: 'out' });
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(mockBack).not.toHaveBeenCalled();
    expect(store.pendingCheck(mockAccount.id)).toBeNull();
    expect(mockForget).toHaveBeenCalledWith('file:///cache/small.jpg');
  });

  test('an expired token sends the person back to check the location again', async () => {
    hold();
    mockTake.mockResolvedValue({ uri: 'file:///cache/raw.jpg', width: 300, height: 400 });
    mockShare.mockResolvedValue(0.4);
    mockForm.mockRejectedValue(new ApiError('check_token_invalid', 409));
    await render(framed(<FaceCameraScreen />));
    await fireEvent.press(screen.getByTestId('attendance-photo-take'));
    await waitFor(() => expect(mockInform).toHaveBeenCalledWith(expect.objectContaining({ title: 'Time ran out' })));
    expect(mockBack).toHaveBeenCalled();
    expect(store.pendingCheck(mockAccount.id)).toBeNull();
  });
});

describe('Attendance history', () => {
  const day = (date: string, status: string, over: Record<string, unknown> = {}) => ({ date, status, attendances: [], corrections: [], ...over });

  test('working days up to today are listed newest first and counted', () => {
    const days = api.historyFrom({ days: [day('2026-12-01', 'present', { attendances: [attendance()] }), day('2026-12-02', 'late'), day('2026-12-05', 'off'), day('2026-12-06', 'absent'), day('2026-12-08', 'upcoming')] });
    const shown = shownDays(days, '2026-12-07');
    expect(shown.map((one) => one.date)).toEqual(['2026-12-06', '2026-12-02', '2026-12-01']);
    expect(tally(shown)).toEqual({ present: 1, late: 1, absent: 1 });
  });

  test('an empty month says so', async () => {
    mockData[api.todayPath] = api.todayFrom(rawToday());
    mockData[api.historyPath('2026-12-01', '2026-12-31')] = [];
    await render(framed(<HistoryScreen />));
    expect(screen.getByText('No attendance this month')).toBeTruthy();
    expect(screen.queryByTestId('history-next')).toBeNull();
  });

  test('an account without an employee reads the server refusal instead of a retry', async () => {
    mockData[`${api.historyPath('2026-12-01', '2026-12-31')}:error`] = new ApiError('employee_missing', 409);
    mockData[api.todayPath] = api.todayFrom(rawToday());
    await render(framed(<HistoryScreen />));
    expect(screen.getByTestId('history-empty')).toBeTruthy();
    expect(screen.getByText("This account isn't linked to an employee yet. Ask HR to link it.")).toBeTruthy();
    expect(screen.queryByText('Try again')).toBeNull();
  });
});
