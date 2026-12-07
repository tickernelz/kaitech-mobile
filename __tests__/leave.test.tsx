import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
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
const mockReplace = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, navigate: mockNavigate, back: mockBack, canGoBack: () => true, replace: mockReplace }),
  useFocusEffect: (effect: () => void) => require('react').useEffect(effect, [effect]),
}));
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
const mockInform = jest.fn(async () => undefined);
const mockConfirm = jest.fn(async () => true);
jest.mock('../src/ui/dialog', () => ({
  ...jest.requireActual('../src/ui/dialog'),
  inform: (...args: unknown[]) => mockInform(...(args as [])),
  confirm: (...args: unknown[]) => mockConfirm(...(args as [])),
}));
const mockNotice = jest.fn();
jest.mock('../src/ui/undo', () => ({ ...jest.requireActual('../src/ui/undo'), showNotice: (label: string) => mockNotice(label) }));

require('../src/i18n');
const { ApiError } = jest.requireActual('../src/api/odoo') as typeof import('../src/api/odoo');
const api = require('../src/features/leave/api') as typeof import('../src/features/leave/api');
const { LeaveScreen, fieldProblems, approvalNote } = require('../src/features/leave/LeaveScreen') as typeof import('../src/features/leave/LeaveScreen');
const { RequestsScreen } = require('../src/features/leave/RequestsScreen') as typeof import('../src/features/leave/RequestsScreen');
const { slashKeys } = require('../src/features/chat/slash') as typeof import('../src/features/chat/slash');
const { noFeatures } = require('../src/features/chat/features') as typeof import('../src/features/chat/features');
const i18n = require('../src/i18n').default as typeof import('../src/i18n').default;

const metrics = { frame: { x: 0, y: 0, width: 360, height: 800 }, insets: { top: 24, left: 0, right: 0, bottom: 16 } };
const framed = (element: React.ReactNode) => <SafeAreaProvider initialMetrics={metrics}>{element}</SafeAreaProvider>;
const t = i18n.t.bind(i18n);

const annual = { id: 3, name: 'Annual leave', requires_allocation: true, remaining_days: 8, allocated_days: 12, taken_days: 4, accepts_document: false, approval: 'both' };
const sick = { id: 4, name: 'Sick leave', requires_allocation: false, remaining_days: null, allocated_days: null, taken_days: null, accepts_document: true, approval: 'manager' };
const sari = { employee_id: 21, name: 'Sari Rahayu', job_title: 'Admin', department: 'Sales', available: true, clashes: [] };
const budi = { employee_id: 22, name: 'Budi', job_title: '', department: null, available: false, clashes: [{ code: 'on_leave', date_from: '2026-12-15', date_to: '2026-12-16' }] };
const leave = (over: Record<string, unknown> = {}) => ({
  id: 90,
  type: { id: 3, name: 'Annual leave' },
  date_from: '2026-12-15',
  date_to: '2026-12-16',
  days: 2,
  reason: 'Family',
  state: 'pending',
  substitute: { employee_id: 21, name: 'Sari Rahayu' },
  approvers: [{ step: 'manager', names: ['Dewi Lestari'] }],
  files: [],
  created_at: '2026-12-06 01:00:00',
  can_cancel: true,
  refuse_reason: null,
  ...over,
});
const thisMonth = new Date().toISOString().slice(0, 8);
const day = (n: number) => `${thisMonth}${String(n).padStart(2, '0')}`;

beforeEach(() => {
  for (const mock of [mockPush, mockBack, mockNavigate, mockReplace, mockBearer, mockForm, mockInvalidate, mockInform, mockConfirm, mockNotice]) mock.mockReset();
  mockConfirm.mockResolvedValue(true);
  for (const key of Object.keys(mockData)) delete mockData[key];
  void i18n.changeLanguage('en');
});

describe('leave api', () => {
  test('types, substitutes, previews and requests keep what they can read', () => {
    expect(api.typesFrom({ types: [annual, sick, { name: 'no id' }] }).map((one) => [one.id, one.remaining, one.approval])).toEqual([[3, 8, 'both'], [4, null, 'manager']]);
    expect(api.substitutesFrom({ people: [sari, budi, { name: 'x' }] }).map((one) => [one.id, one.available, one.clashes.map((clash) => clash.code)])).toEqual([[21, true, []], [22, false, ['on_leave']]]);
    expect(api.previewFrom({ days: 2, remaining_days_after: 6, approvers: [{ step: 'manager', names: ['Dewi'] }, { step: 'odd' }], problems: [{ code: 'quota_exceeded', remaining_days: 1 }] })).toEqual({
      days: 2,
      remainingAfter: 6,
      approvers: [{ step: 'manager', names: ['Dewi'] }],
      problems: [{ code: 'quota_exceeded', remaining: 1, dateFrom: null, dateTo: null }],
    });
    expect(api.leaveFrom(leave({ state: 'strange' }))).toBeNull();
    expect(api.pageFrom({ leaves: [leave(), { id: 1 }], next_offset: 30 }).leaves).toHaveLength(1);
  });

  test('a request without files goes as JSON and with files as multipart', async () => {
    mockBearer.mockResolvedValue({ leave: leave(), replayed: false });
    const ask = { key: 'key-0000-0000-0000-0001', typeId: 3, dateFrom: '2026-12-15', dateTo: '2026-12-16', substituteId: 21, reason: 'Family', files: [] };
    await api.askLeave(mockAccount as never, ask);
    expect(mockBearer).toHaveBeenLastCalledWith(mockAccount, '/kaitech_mobile/leave', { method: 'POST', body: { key: ask.key, type_id: '3', date_from: '2026-12-15', date_to: '2026-12-16', substitute_id: '21', reason: 'Family' } });
    mockForm.mockResolvedValue({ leave: leave(), replayed: false });
    const file = { uri: 'file:///a.pdf', name: 'letter.pdf', type: 'application/pdf', size: 10 };
    await api.askLeave(mockAccount as never, { ...ask, files: [file] });
    expect(mockForm.mock.calls[0][3]).toEqual([{ field: 'files', file }]);
  });
});

describe('leave wording', () => {
  test('a substitute clash marks the dates and a missing substitute waits for a send attempt', () => {
    const problems = api.previewFrom({ problems: [{ code: 'substitute_on_leave', date_from: '2026-12-15', date_to: '2026-12-16' }, { code: 'substitute_required' }] }).problems;
    expect(fieldProblems(problems, 'Sari Rahayu', t, 'en', false)).toEqual({ dates: 'These dates clash with time off of Sari Rahayu, your substitute.', substitute: null });
    expect(fieldProblems(problems.slice(1), '', t, 'en', true)).toEqual({ dates: null, substitute: 'Choose a substitute.' });
  });

  test('the note names who approves', () => {
    expect(approvalNote(2, [{ step: 'manager', names: ['Dewi Lestari'] }, { step: 'hr', names: [] }], t, 'en')).toBe('2 working days. Approved by Dewi Lestari, then recorded by the HR team.');
    expect(approvalNote(1, [], t, 'en')).toBe('1 working day. Recorded without approval.');
  });

  test('/absen is offered to team accounts with attendance only', () => {
    const base = { features: noFeatures, team: true, editing: false, urgent: false, canTask: false };
    expect(slashKeys({ ...base, attendance: true }).slice(0, 3)).toEqual(['doc', 'base', 'absen']);
    expect(slashKeys({ ...base, attendance: false })).not.toContain('absen');
    expect(slashKeys({ ...base, team: false, attendance: true })).not.toContain('absen');
  });
});

describe('Time off request', () => {
  test('an account without an employee reads the server refusal instead of a retry', async () => {
    mockData[`${api.typesPath}:error`] = new ApiError('employee_missing', 409);
    await render(framed(<LeaveScreen />));
    expect(screen.getByTestId('leave-empty')).toBeTruthy();
    expect(screen.getByText("This account isn't linked to an employee yet. Ask HR to link it.")).toBeTruthy();
    expect(screen.queryByText('Try again')).toBeNull();
  });

  test('without a type it says HR has given none', async () => {
    mockData[api.typesPath] = [];
    await render(framed(<LeaveScreen />));
    expect(screen.getByText('No time off type available')).toBeTruthy();
    expect(screen.queryByTestId('leave-send')).toBeNull();
  });

  test('sending an empty form marks every missing field and sends nothing', async () => {
    mockData[api.typesPath] = api.typesFrom({ types: [annual] });
    await render(framed(<LeaveScreen />));
    expect(screen.getByText('8 days')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('leave-send'));
    expect(screen.getByTestId('leave-from-error')).toBeTruthy();
    expect(screen.getByTestId('leave-substitute-error')).toBeTruthy();
    expect(screen.getByTestId('leave-reason-error')).toBeTruthy();
    expect(mockBearer).not.toHaveBeenCalled();
  });

  test('a filled form previews, then sends with the chosen substitute and goes to the request list', async () => {
    mockData[api.typesPath] = api.typesFrom({ types: [annual, sick] });
    mockBearer.mockImplementation(async (_account: unknown, path: string) => {
      if (path === '/kaitech_mobile/leave/substitutes') return { people: [sari, budi] };
      if (path === '/kaitech_mobile/leave/preview') return { days: 2, remaining_days_after: 6, approvers: [{ step: 'manager', names: ['Dewi Lestari'] }], problems: [] };
      if (path === '/kaitech_mobile/leave') return { leave: leave(), replayed: false };
      throw new Error(path);
    });
    await render(framed(<LeaveScreen />));
    await fireEvent.press(screen.getByTestId('leave-from'));
    await fireEvent.press(screen.getByTestId(`leave-date-grid-${day(15)}`));
    await fireEvent.press(screen.getByTestId('leave-to'));
    await fireEvent.press(screen.getByTestId(`leave-date-grid-${day(16)}`));
    await fireEvent.press(screen.getByTestId('leave-substitute'));
    expect(await screen.findByText('On time off Tue, Dec 15 – Wed, Dec 16')).toBeTruthy();
    expect(screen.getByTestId('leave-substitute-22').props.accessibilityState).toMatchObject({ disabled: true });
    await fireEvent.press(screen.getByTestId('leave-substitute-21'));
    await fireEvent.changeText(screen.getByTestId('leave-reason'), 'Taking my parents to the doctor');
    expect(await screen.findByText('2 working days. Approved by Dewi Lestari.')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('leave-send'));
    await waitFor(() => expect(mockNotice).toHaveBeenCalledWith('Time off request sent'));
    expect(mockBearer).toHaveBeenCalledWith(mockAccount, '/kaitech_mobile/leave', { method: 'POST', body: { key: 'key-0000-0000-0000-0001', type_id: '3', date_from: day(15), date_to: day(16), substitute_id: '21', reason: 'Taking my parents to the doctor' } });
    expect(mockInvalidate).toHaveBeenCalledWith('u1_a:leave.');
    expect(mockReplace).toHaveBeenCalledWith('/leave/requests');
  });

  test('a request that is accepted after the form was left does not replace the screen the person is on', async () => {
    mockData[api.typesPath] = api.typesFrom({ types: [annual] });
    let answer: (value: unknown) => void = () => undefined;
    mockBearer.mockImplementation(async (_account: unknown, path: string) => {
      if (path === '/kaitech_mobile/leave/substitutes') return { people: [sari] };
      if (path === '/kaitech_mobile/leave/preview') return { days: 1, remaining_days_after: 7, approvers: [], problems: [] };
      if (path === '/kaitech_mobile/leave') return new Promise((resolve) => (answer = resolve));
      throw new Error(path);
    });
    await render(framed(<LeaveScreen />));
    await fireEvent.press(screen.getByTestId('leave-from'));
    await fireEvent.press(screen.getByTestId(`leave-date-grid-${day(15)}`));
    await fireEvent.press(screen.getByTestId('leave-substitute'));
    await fireEvent.press(await screen.findByTestId('leave-substitute-21'));
    await fireEvent.changeText(screen.getByTestId('leave-reason'), 'Family');
    await screen.findByTestId('leave-note');
    await fireEvent.press(screen.getByTestId('leave-send'));
    await waitFor(() => expect(mockBearer).toHaveBeenCalledWith(mockAccount, '/kaitech_mobile/leave', expect.anything()));
    screen.unmount();
    answer({ leave: leave(), replayed: false });
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(mockReplace).not.toHaveBeenCalled();
  });

  test('a clash the server finds on send shows on the dates', async () => {
    mockData[api.typesPath] = api.typesFrom({ types: [annual] });
    let sent = false;
    mockBearer.mockImplementation(async (_account: unknown, path: string) => {
      if (path === '/kaitech_mobile/leave/substitutes') return { people: [sari] };
      if (path === '/kaitech_mobile/leave/preview') {
        return { days: 1, remaining_days_after: 7, approvers: [], problems: sent ? [{ code: 'substitute_covering', date_from: day(15), date_to: day(15) }] : [] };
      }
      if (path === '/kaitech_mobile/leave') {
        sent = true;
        throw new ApiError('substitute_covering', 409);
      }
      throw new Error(path);
    });
    await render(framed(<LeaveScreen />));
    await fireEvent.press(screen.getByTestId('leave-from'));
    await fireEvent.press(screen.getByTestId(`leave-date-grid-${day(15)}`));
    await fireEvent.press(screen.getByTestId('leave-substitute'));
    await fireEvent.press(await screen.findByTestId('leave-substitute-21'));
    await fireEvent.changeText(screen.getByTestId('leave-reason'), 'Family');
    await screen.findByTestId('leave-note');
    await fireEvent.press(screen.getByTestId('leave-send'));
    expect(await screen.findByText('Sari Rahayu already covers for someone on these dates.')).toBeTruthy();
    expect(mockNotice).not.toHaveBeenCalled();
  });
});

describe('My time off requests', () => {
  test('a waiting request can be cancelled; an empty list offers a new request', async () => {
    mockData[api.requestsPath] = api.pageFrom({ leaves: [leave(), leave({ id: 91, state: 'refused', can_cancel: false, refuse_reason: 'Audit week' })], next_offset: null });
    mockBearer.mockResolvedValue({ leave: leave({ state: 'cancelled', can_cancel: false }) });
    await render(framed(<RequestsScreen />));
    expect(screen.getByText('Refused')).toBeTruthy();
    expect(screen.getByText('Audit week')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('leave-request-90'));
    await waitFor(() => expect(mockBearer).toHaveBeenCalledWith(mockAccount, '/kaitech_mobile/leave/90/cancel', { method: 'POST', body: {} }));
    expect(mockNotice).toHaveBeenCalledWith('Request cancelled');
    await screen.unmount();
    mockData[api.requestsPath] = api.pageFrom({ leaves: [], next_offset: null });
    await render(framed(<RequestsScreen />));
    expect(screen.getByText('No time off requests yet')).toBeTruthy();
    expect(screen.getByTestId('leave-requests-new')).toBeTruthy();
  });

  test('an account without an employee reads the server refusal instead of a retry', async () => {
    mockData[`${api.requestsPath}:error`] = new ApiError('employee_missing', 409);
    await render(framed(<RequestsScreen />));
    expect(screen.getByTestId('leave-requests-empty')).toBeTruthy();
    expect(screen.getByText("This account isn't linked to an employee yet. Ask HR to link it.")).toBeTruthy();
    expect(screen.queryByText('Try again')).toBeNull();
  });
});
