import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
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
const mockPush = jest.fn();
const mockBack = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush, navigate: jest.fn(), back: mockBack, canGoBack: () => true, replace: jest.fn() }), useFocusEffect: () => undefined }));
let mockWindow: 'compact' | 'expanded' = 'compact';
jest.mock('../src/layout/windowClass', () => ({ ...jest.requireActual('../src/layout/windowClass'), useWindowClass: () => ({ windowClass: mockWindow, width: mockWindow === 'compact' ? 360 : 1192, height: 800, landscape: mockWindow !== 'compact', short: false }) }));
const mockAccount = { id: 'u1_a', name: 'Dewi Lestari', partnerId: 3, userId: 9, origin: 'https://a.test', db: 'lab0' };
jest.mock('../src/auth/session', () => ({ ...jest.requireActual('../src/auth/session'), useSession: () => ({ active: mockAccount }) }));
const mockBearer = jest.fn();
jest.mock('../src/api/odoo', () => ({ ...jest.requireActual('../src/api/odoo'), bearer: (...args: unknown[]) => mockBearer(...args) }));
const mockData: Record<string, unknown> = {};
const mockPaths: (string | null)[] = [];
const mockUpdate = jest.fn();
const mockInvalidate = jest.fn();
jest.mock('../src/api/resource', () => ({
  useResource: (path: string | null) => {
    mockPaths.push(path);
    return { data: path ? mockData[path] : undefined, loading: false, error: undefined, refresh: async () => undefined, key: path };
  },
  update: (...args: unknown[]) => mockUpdate(...args),
  invalidate: (...args: unknown[]) => mockInvalidate(...args),
}));
const mockPrompt = jest.fn();
const mockInform = jest.fn(async () => undefined);
jest.mock('../src/ui/dialog', () => ({ ...jest.requireActual('../src/ui/dialog'), prompt: (...args: unknown[]) => mockPrompt(...args), inform: (...args: unknown[]) => mockInform(...(args as [])) }));
const mockNotice = jest.fn();
jest.mock('../src/ui/undo', () => ({ ...jest.requireActual('../src/ui/undo'), showNotice: (label: string) => mockNotice(label) }));

require('../src/i18n');
const { ApiError } = jest.requireActual('../src/api/odoo') as typeof import('../src/api/odoo');
const api = require('../src/features/approvals/api') as typeof import('../src/features/approvals/api');
const format = require('../src/features/approvals/format') as typeof import('../src/features/approvals/format');
const { InboxScreen } = require('../src/features/approvals/InboxScreen') as typeof import('../src/features/approvals/InboxScreen');
const { DetailScreen } = require('../src/features/approvals/DetailScreen') as typeof import('../src/features/approvals/DetailScreen');

const metrics = { frame: { x: 0, y: 0, width: 360, height: 800 }, insets: { top: 24, left: 0, right: 0, bottom: 16 } };
const framed = (element: React.ReactNode) => <SafeAreaProvider initialMetrics={metrics}>{element}</SafeAreaProvider>;

const rawItem = (id: number, over: Record<string, unknown> = {}) => ({
  source: 'leave',
  id,
  title: `Cuti Rian ${id}`,
  summary: '2 days',
  state: 'waiting',
  needs_me: true,
  stage: { label: 'Manager', step: 1, steps: 2 },
  requester: { user_id: 7, partner_id: 9, name: 'Rian Hakim', initials: 'RH', photo: null },
  submitted_at: '2026-12-04T09:40:00Z',
  decided_at: null,
  ...over,
});
const rawDetail = (over: Record<string, unknown> = {}) => ({
  approval: {
    ...rawItem(4),
    requester: { user_id: 7, partner_id: 9, name: 'Rian Hakim', photo: null, job_title: 'Consultant', team: 'Discovery' },
    fields: [{ label: 'Type', value: 'Annual leave' }, { label: 'Days', value: '2' }],
    lines: [],
    reason: 'Family trip',
    decision: null,
    flow: [
      { name: 'Dewi Lestari', role: 'Manager', state: 'current', is_me: true, decided_at: null },
      { name: 'HR Team', role: 'Time off', state: 'next', is_me: false, decided_at: null },
    ],
    next_step: null,
    actions: { approve: true, reject: true },
    ...over,
  },
});
const page = (items: unknown[], extra: Record<string, unknown> = {}) => api.pageFrom({ sources: [{ key: 'leave', label: 'Leave' }, { key: 'purchase', label: 'Purchase' }], counts: { waiting: 1 }, items, next_offset: null, ...extra });

beforeEach(() => {
  for (const mock of [mockPush, mockBack, mockBearer, mockUpdate, mockInvalidate, mockPrompt, mockInform, mockNotice]) mock.mockReset();
  for (const key of Object.keys(mockData)) delete mockData[key];
  mockPaths.length = 0;
  mockWindow = 'compact';
});

describe('approvals api', () => {
  test('a page keeps well-formed items, its sources and the waiting count, and drops what it cannot read', () => {
    const read = api.pageFrom({ sources: [{ key: 'leave', label: 'Leave' }, { label: 'no key' }], counts: { waiting: 3 }, items: [rawItem(1), { id: 'x' }, { source: 'leave' }, rawItem(2, { state: 'strange' })], next_offset: 30 });
    expect(read.sources).toEqual([{ key: 'leave', label: 'Leave' }]);
    expect(read.waiting).toBe(3);
    expect(read.items.map((item) => [item.id, item.state, item.needsMe])).toEqual([[1, 'waiting', true], [2, 'waiting', true]]);
    expect(read.next).toBe(30);
    expect(api.pageFrom(null)).toEqual({ sources: [], waiting: 0, items: [], next: null });
  });

  test('the list asks for one box, one page and, only when chosen, one source', async () => {
    mockBearer.mockResolvedValue({ sources: [], counts: { waiting: 0 }, items: [], next_offset: null });
    await api.readPage(mockAccount as never, 'mine', null, 30);
    expect(mockBearer).toHaveBeenLastCalledWith(mockAccount, '/kaitech_mobile/approvals', { query: { box: 'mine', limit: 30, offset: 30 } });
    await api.readPage(mockAccount as never, 'waiting', 'purchase');
    expect(mockBearer).toHaveBeenLastCalledWith(mockAccount, '/kaitech_mobile/approvals', { query: { box: 'waiting', limit: 30, offset: 0, source: 'purchase' } });
  });

  test('approve posts an empty body and reject posts the reason', async () => {
    mockBearer.mockResolvedValue(rawDetail({ state: 'approved', actions: { approve: false, reject: false } }));
    const approved = await api.decide(mockAccount as never, 'leave', 4, 'approve');
    expect(mockBearer).toHaveBeenLastCalledWith(mockAccount, '/kaitech_mobile/approvals/leave/4/approve', { method: 'POST', body: {} });
    expect(approved).toMatchObject({ already: false, approval: { state: 'approved' } });
    await api.decide(mockAccount as never, 'leave', 4, 'reject', 'Busy week');
    expect(mockBearer).toHaveBeenLastCalledWith(mockAccount, '/kaitech_mobile/approvals/leave/4/reject', { method: 'POST', body: { reason: 'Busy week' } });
  });

  test('a repeated decision of mine reads as done; someone else’s reads as already decided; other refusals stay errors', async () => {
    const mine = rawDetail({ state: 'approved', decision: { verdict: 'approved', by: 'Sari', user_id: 9, reason: null, decided_at: '2026-12-05T01:00:00Z' } });
    mockBearer.mockRejectedValueOnce(new ApiError('already_decided', 409, null, null, mine));
    expect(await api.decide(mockAccount as never, 'leave', 4, 'approve')).toMatchObject({ already: false });
    const theirs = rawDetail({ state: 'approved', decision: { verdict: 'approved', by: 'Dewi Lestari', user_id: 12, reason: null, decided_at: null } });
    mockBearer.mockRejectedValueOnce(new ApiError('already_decided', 409, null, null, theirs));
    expect(await api.decide(mockAccount as never, 'leave', 4, 'approve')).toMatchObject({ already: true, approval: { decision: { by: 'Dewi Lestari', userId: 12 } } });
    mockBearer.mockRejectedValueOnce(new ApiError('not_approver', 403));
    await expect(api.decide(mockAccount as never, 'leave', 4, 'approve')).rejects.toMatchObject({ code: 'not_approver' });
    mockBearer.mockRejectedValueOnce(new ApiError('already_decided', 409, null, null, null));
    await expect(api.decide(mockAccount as never, 'leave', 4, 'approve')).rejects.toMatchObject({ code: 'already_decided' });
  });
});

describe('approvals rows', () => {
  const item = (over: Record<string, unknown>) => api.itemFrom(rawItem(1, over))!;

  test('what waits on me is warn; what runs elsewhere names its stage and step; decided items carry their verdict', () => {
    expect(format.rowView(item({}), 'waiting')).toMatchObject({ tone: 'warn', icon: 'vacation', chip: { tone: 'warn', text: { key: 'approvals.state.needsMe' } }, meta: { kind: 'when' } });
    expect(format.rowView(item({ needs_me: false, stage: { label: 'Direktur', step: 2, steps: 3 } }), 'waiting')).toMatchObject({
      tone: 'neutral',
      chip: { tone: 'neutral', text: { key: 'approvals.state.at', values: { stage: 'Direktur' } } },
      meta: { kind: 'step', text: { values: { step: 2, steps: 3 } } },
    });
    expect(format.rowView(item({ state: 'rejected', needs_me: false, stage: null, decided_at: '2026-12-05T00:00:00Z' }), 'done')).toMatchObject({ chip: { tone: 'danger' }, meta: { kind: 'when', at: '2026-12-05T00:00:00Z' } });
    expect(format.rowView(item({ source: 'purchase', state: 'approved', needs_me: false }), 'mine')).toMatchObject({ icon: 'table', chip: { tone: 'ok' } });
  });

  test('the waiting box splits into mine and running; other boxes stay one group; an empty box has no section', () => {
    const items = [item({}), item({ needs_me: false })].map((one, index) => ({ ...one, id: index + 1 }));
    expect(format.sectionsOf(items, 'waiting').map((section) => [section.key, section.data.length])).toEqual([['mine', 1], ['running', 1]]);
    expect(format.sectionsOf(items, 'mine').map((section) => section.key)).toEqual(['all']);
    expect(format.sectionsOf([], 'waiting')).toEqual([]);
  });

  test('times read as today, days ago, or a date', () => {
    const now = new Date(2026, 11, 5, 10, 0).getTime();
    const at = (days: number) => new Date(2026, 11, 5 - days, 9, 40).toISOString();
    expect(format.whenOf(at(0), now, 'en-US')).toMatchObject({ kind: 'today' });
    expect(format.whenOf(at(2), now, 'en-US')).toMatchObject({ kind: 'days', days: 2 });
    expect(format.whenOf(at(30), now, 'en-US')).toMatchObject({ kind: 'date' });
    expect(format.whenOf('not a date', now, 'en-US')).toBeNull();
    expect(format.whenOf(null, now, 'en-US')).toBeNull();
  });
});

describe('Persetujuan inbox', () => {
  test('lists what waits on me, then In progress, each row opening its detail', async () => {
    mockData['approvals.waiting.all'] = page([rawItem(1), rawItem(2, { needs_me: false, stage: { label: 'Direktur', step: 2, steps: 3 } })]);
    await render(framed(<InboxScreen />));
    expect(screen.getByTestId('approvals-box-waiting')).toHaveTextContent('Waiting 1');
    expect(screen.getByTestId('approvals-row-leave-1')).toHaveTextContent('Waiting for you', { exact: false });
    expect(screen.getByTestId('approvals-section-running')).toHaveTextContent('In progress');
    expect(screen.getByTestId('approvals-row-leave-2')).toHaveTextContent('Step 2 of 3', { exact: false });
    await fireEvent.press(screen.getByTestId('approvals-row-leave-1'));
    expect(mockPush).toHaveBeenLastCalledWith({ pathname: '/approvals/[source]/[id]', params: { source: 'leave', id: '1' } });
  });

  test('the box segments keep their label width and scroll when they outgrow a small screen at a large font', async () => {
    mockData['approvals.waiting.all'] = page([rawItem(1)], { counts: { waiting: 128 } });
    await render(framed(<InboxScreen />));
    for (const box of ['waiting', 'mine', 'done']) {
      expect(StyleSheet.flatten(screen.getByTestId(`approvals-box-${box}`).props.style)).toMatchObject({ flexGrow: 0, flexShrink: 0 });
    }
    let node = screen.getByTestId('approvals-box').parent;
    while (node && node.props.horizontal !== true) node = node.parent;
    expect(node?.props.horizontal).toBe(true);
  });

  test('the offline note keeps the list side margin, since the list itself has none for the scrolling strip', async () => {
    const network = jest.requireActual('./fixtures/network') as typeof import('./fixtures/network');
    mockData['approvals.waiting.all'] = page([rawItem(1)]);
    try {
      await render(framed(<InboxScreen />));
      await act(async () => network.setNetwork({ isConnected: false, isInternetReachable: false }));
      let node = screen.getByTestId('approvals-connection-offline').parent;
      while (node && StyleSheet.flatten(node.props.style)?.paddingHorizontal === undefined) node = node.parent;
      expect(StyleSheet.flatten(node?.props.style)).toMatchObject({ paddingHorizontal: 16 });
    } finally {
      await act(async () => network.setNetwork({ isConnected: true, isInternetReachable: true }));
    }
  });

  test('a failed next page is said, and the rows already shown stay', async () => {
    mockData['approvals.waiting.all'] = page([rawItem(1)], { next_offset: 30 });
    mockBearer.mockRejectedValueOnce(new ApiError('server', 502));
    await render(framed(<InboxScreen />));
    await fireEvent(screen.getByTestId('approvals-list'), 'onEndReached');
    expect(mockBearer).toHaveBeenCalledWith(mockAccount, '/kaitech_mobile/approvals', { query: { box: 'waiting', limit: 30, offset: 30 } });
    expect(mockNotice).toHaveBeenCalledWith("Couldn't load more. Pull down to try again.");
    expect(screen.getByTestId('approvals-row-leave-1')).toBeTruthy();
  });

  test('an empty waiting box says nothing waits; other boxes have their own empty line', async () => {
    mockData['approvals.waiting.all'] = page([], { counts: { waiting: 0 } });
    mockData['approvals.done.all'] = page([]);
    await render(framed(<InboxScreen />));
    expect(screen.getByTestId('approvals-nothing')).toHaveTextContent('Nothing is waiting for you', { exact: false });
    expect(screen.getByTestId('approvals-box-waiting')).toHaveTextContent('Waiting');
    await fireEvent.press(screen.getByTestId('approvals-box-done'));
    expect(screen.getByTestId('approvals-empty')).toHaveTextContent('Nothing decided yet', { exact: false });
  });

  test('the filter offers the server sources and narrows the list to one; one source needs no filter', async () => {
    mockData['approvals.waiting.all'] = page([rawItem(1)]);
    mockData['approvals.waiting.purchase'] = page([]);
    const view = await render(framed(<InboxScreen />));
    await fireEvent.press(screen.getByTestId('approvals-filter'));
    const sheet = screen.getByTestId('approvals-filter-sheet');
    expect(within(sheet).getByTestId('approvals-source-leave')).toBeTruthy();
    await fireEvent.press(within(sheet).getByTestId('approvals-source-purchase'));
    expect(mockPaths).toContain('approvals.waiting.purchase');
    expect(screen.getByTestId('approvals-filter-dot')).toBeTruthy();
    expect(screen.getByTestId('approvals-empty')).toHaveTextContent('Nothing of this type here', { exact: false });
    mockData['approvals.waiting.all'] = api.pageFrom({ sources: [{ key: 'leave', label: 'Leave' }], counts: { waiting: 0 }, items: [], next_offset: null });
    delete mockData['approvals.waiting.purchase'];
    await view.rerender(framed(<InboxScreen key="one-source" />));
    expect(screen.queryByTestId('approvals-filter')).toBeNull();
  });
});

describe('Persetujuan on a landscape tablet (figcraft Tablet · Persetujuan)', () => {
  test('the list sits at 420 dp beside the detail; a row opens in place and a decision returns to the list', async () => {
    mockWindow = 'expanded';
    mockData['approvals.waiting.all'] = page([rawItem(4), rawItem(5)]);
    mockData['approvals.detail.leave.4'] = api.detailFrom(rawDetail());
    mockBearer.mockResolvedValue(rawDetail({ state: 'approved', actions: { approve: false, reject: false }, decision: { verdict: 'approved', by: 'Dewi Lestari', reason: null, decided_at: null } }));
    await render(framed(<InboxScreen />));
    expect(Object.assign({}, ...[screen.getByTestId('pane-list').props.style].flat(3).filter(Boolean)).width).toBe(420);
    expect(screen.getByTestId('approvals-pick')).toHaveTextContent('Choose a request to read it and decide.');
    expect(screen.getByTestId('approvals-row-leave-4').props.accessibilityState).toEqual({ selected: false });
    await fireEvent.press(screen.getByTestId('approvals-row-leave-4'));
    expect(mockPush).not.toHaveBeenCalled();
    expect(screen.getByTestId('approvals-row-leave-4').props.accessibilityState).toEqual({ selected: true });
    expect(screen.getByTestId('approval-requester')).toHaveTextContent('Rian Hakim', { exact: false });
    expect(within(screen.getByTestId('pane-detail')).queryByTestId('header-back')).toBeNull();
    await fireEvent.press(screen.getByTestId('approval-approve'));
    expect(mockBearer).toHaveBeenCalledWith(mockAccount, '/kaitech_mobile/approvals/leave/4/approve', { method: 'POST', body: {} });
    expect(mockBack).not.toHaveBeenCalled();
    expect(screen.getByTestId('approvals-pick')).toBeTruthy();
  });
});

describe('Persetujuan detail', () => {
  const detailKey = 'approvals.detail.leave.4';

  test('shows the requester, fields, reason and flow with my turn', async () => {
    mockData[detailKey] = api.detailFrom(rawDetail());
    await render(framed(<DetailScreen source="leave" id={4} />));
    expect(screen.getByTestId('approval-requester')).toHaveTextContent('Rian Hakim', { exact: false });
    expect(screen.getByTestId('approval-requester')).toHaveTextContent('Consultant · Discovery', { exact: false });
    expect(screen.getByTestId('approval-fields')).toHaveTextContent('Annual leave', { exact: false });
    expect(screen.getByTestId('approval-reason')).toHaveTextContent('Family trip', { exact: false });
    expect(screen.getByTestId('approval-step-current')).toHaveTextContent('Your turn', { exact: false });
    expect(screen.getByTestId('approval-step-next')).toHaveTextContent('Next', { exact: false });
    expect(screen.getByText('Leave request')).toBeTruthy();
  });

  test('Approve decides on the server, refreshes the lists and goes back', async () => {
    mockData[detailKey] = api.detailFrom(rawDetail());
    mockBearer.mockResolvedValue(rawDetail({ state: 'approved', actions: { approve: false, reject: false }, decision: { verdict: 'approved', by: 'Dewi Lestari', reason: null, decided_at: null } }));
    await render(framed(<DetailScreen source="leave" id={4} />));
    await fireEvent.press(screen.getByTestId('approval-approve'));
    expect(mockBearer).toHaveBeenCalledWith(mockAccount, '/kaitech_mobile/approvals/leave/4/approve', { method: 'POST', body: {} });
    expect(mockUpdate).toHaveBeenCalledWith('u1_a:approvals.detail.leave.4', expect.any(Function));
    expect(mockInvalidate).toHaveBeenCalledWith('u1_a:approvals.waiting.');
    expect(mockNotice).toHaveBeenCalledWith('Approved: Cuti Rian 4');
    expect(mockBack).toHaveBeenCalled();
  });

  test('Reject asks for a reason of at most 500 characters; cancelling sends nothing', async () => {
    mockData[detailKey] = api.detailFrom(rawDetail());
    mockPrompt.mockResolvedValueOnce(null);
    await render(framed(<DetailScreen source="leave" id={4} />));
    await fireEvent.press(screen.getByTestId('approval-reject'));
    expect(mockPrompt).toHaveBeenLastCalledWith(expect.objectContaining({ input: expect.objectContaining({ required: true, maxLength: 500 }) }));
    expect(mockBearer).not.toHaveBeenCalled();
    mockPrompt.mockResolvedValueOnce('  Busy week  ');
    mockBearer.mockResolvedValue(rawDetail({ state: 'rejected', actions: { approve: false, reject: false } }));
    await fireEvent.press(screen.getByTestId('approval-reject'));
    expect(mockBearer).toHaveBeenLastCalledWith(mockAccount, '/kaitech_mobile/approvals/leave/4/reject', { method: 'POST', body: { reason: 'Busy week' } });
    expect(mockNotice).toHaveBeenCalledWith('Rejected: Cuti Rian 4');
  });

  test('a refusal is told in words and keeps the screen; someone else deciding first is told by name', async () => {
    mockData[detailKey] = api.detailFrom(rawDetail());
    mockBearer.mockRejectedValueOnce(new ApiError('approval_refused', 409, 'A vendor bill is already posted.'));
    await render(framed(<DetailScreen source="leave" id={4} />));
    await fireEvent.press(screen.getByTestId('approval-approve'));
    expect(mockInform).toHaveBeenLastCalledWith(expect.objectContaining({ body: 'A vendor bill is already posted.' }));
    expect(mockBack).not.toHaveBeenCalled();
    mockBearer.mockRejectedValueOnce(new ApiError('already_decided', 409, null, null, rawDetail({ state: 'approved', decision: { verdict: 'approved', by: 'Sari', reason: null, decided_at: null }, actions: { approve: false, reject: false } })));
    await fireEvent.press(screen.getByTestId('approval-approve'));
    expect(mockInform).toHaveBeenLastCalledWith(expect.objectContaining({ body: 'Sari decided this request first.' }));
    expect(mockBack).not.toHaveBeenCalled();
  });

  test('without a decision to make there is no action bar, and a decision shows who made it', async () => {
    mockData[detailKey] = api.detailFrom(rawDetail({ state: 'rejected', needs_me: false, actions: { approve: false, reject: false }, decision: { verdict: 'rejected', by: 'Sari', reason: 'Clash with audit', decided_at: null } }));
    await render(framed(<DetailScreen source="leave" id={4} />));
    expect(screen.queryByTestId('approval-actions')).toBeNull();
    expect(screen.getByTestId('approval-decision')).toHaveTextContent('Rejected by Sari', { exact: false });
    expect(screen.getByTestId('approval-decision')).toHaveTextContent('Clash with audit', { exact: false });
  });
});
