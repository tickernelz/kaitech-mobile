import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import type { EmailThread, Mailbox, ThreadPage } from '../src/features/email/api';

const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true, dismissTo: jest.fn() };
const mockStore = new Map<string, string>();
const mockData = new Map<string, unknown>();
const mockAsked: string[] = [];
const mockApi = {
  connect: jest.fn(),
  send: jest.fn(),
  composeStart: jest.fn(),
  allowAutomation: jest.fn(),
  disconnect: jest.fn(),
  threads: jest.fn(),
  syncNow: jest.fn(),
};
let mockConfirm = true;
let mockList: { data: unknown[]; onEndReached?: () => void } = { data: [] };

jest.mock('react-native-reanimated', () => {
  const { View } = jest.requireActual('react-native');
  const chain = (): unknown => new Proxy(() => undefined, { get: () => chain(), apply: () => chain() });
  return {
    __esModule: true,
    default: { View },
    Easing: chain(),
    useReducedMotion: () => true,
    useSharedValue: (value: unknown) => ({ get: () => value, set: () => undefined }),
    useAnimatedStyle: (style: () => object) => style(),
    withTiming: (value: unknown) => value,
    defineAnimation: (value: unknown) => value,
  };
});
jest.mock('react-native-worklets', () => ({ scheduleOnRN: (fn: (...args: unknown[]) => void, ...args: unknown[]) => fn(...args) }));
jest.mock('@shopify/flash-list', () => {
  const { createElement, forwardRef } = jest.requireActual('react');
  const { FlatList } = jest.requireActual('react-native');
  return {
    FlashList: forwardRef((props: { data: unknown[]; onEndReached?: () => void }, ref: unknown) => {
      mockList = props;
      return createElement(FlatList, { ...props, ref });
    }),
  };
});
jest.mock('expo-sqlite/kv-store', () => ({
  __esModule: true,
  default: {
    getItemSync: (key: string) => mockStore.get(key) ?? null,
    setItemSync: (key: string, value: string) => mockStore.set(key, value),
    removeItemSync: (key: string) => mockStore.delete(key),
    getAllKeysSync: () => [...mockStore.keys()],
  },
}));
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  useFocusEffect: (effect: () => void) => jest.requireActual<typeof import('react')>('react').useEffect(effect, [effect]),
  useLocalSearchParams: () => ({}),
}));
jest.mock('../src/auth/session', () => {
  const account = { id: 'u1_a', origin: 'https://lab0.kaitech.io', db: 'lab0', name: 'Dewi', userId: 2, partnerId: 3 };
  return { useSession: () => ({ active: { ...account } }), getSession: () => ({ accounts: [account] }), onAccountForgotten: () => undefined };
});
jest.mock('../src/auth/useAccess', () => ({ useCan: () => true }));
let mockWindow: 'expanded' | null = null;
jest.mock('../src/layout/windowClass', () => {
  const actual = jest.requireActual('../src/layout/windowClass');
  return { ...actual, useWindowClass: () => (mockWindow ? { windowClass: mockWindow, width: 1192, height: 772, landscape: true, short: false } : actual.useWindowClass()) };
});
jest.mock('../src/api/resource', () => ({
  useResource: (path: string | null) => {
    if (path) mockAsked.push(path);
    const found = path ? [...mockData.entries()].find(([prefix]) => path.startsWith(prefix)) : undefined;
    return { data: found?.[1], error: undefined, loading: false, refresh: async () => undefined, key: path };
  },
  update: () => undefined,
  invalidate: () => undefined,
  peek: (_account: unknown, path: string) => mockData.get(path),
}));
jest.mock('../src/features/email/api', () => ({ ...jest.requireActual('../src/features/email/api'), ...mockApi }));
jest.mock('../src/ui/dialog', () => ({ confirm: async () => mockConfirm, notify: jest.fn() }));
jest.mock('../src/features/activity/ScheduleSheet', () => ({
  ScheduleSheet: ({ mode }: { mode: { summary?: string } }) => {
    const { Text } = jest.requireActual('react-native');
    return <Text testID="schedule">{mode.summary}</Text>;
  },
}));

require('../src/i18n');
const { ApiError } = require('../src/api/odoo') as typeof import('../src/api/odoo');
const { EmailHome } = require('../src/features/email/InboxScreen') as typeof import('../src/features/email/InboxScreen');
const { ThreadScreen } = require('../src/features/email/ThreadScreen') as typeof import('../src/features/email/ThreadScreen');
const { ComposeScreen } = require('../src/features/email/ComposeScreen') as typeof import('../src/features/email/ComposeScreen');
const { ConnectScreen } = require('../src/features/email/ConnectScreen') as typeof import('../src/features/email/ConnectScreen');
const { AccountScreen } = require('../src/features/email/AccountScreen') as typeof import('../src/features/email/AccountScreen');

const metrics = { frame: { x: 0, y: 0, width: 360, height: 800 }, insets: { top: 24, left: 0, right: 0, bottom: 16 } };
const framed = (element: React.ReactNode) => <SafeAreaProvider initialMetrics={metrics}>{element}</SafeAreaProvider>;

function mailbox(change: Partial<Mailbox> = {}): Mailbox {
  return {
    id: 12,
    email: 'dewi@kaitech.example',
    name: 'Dewi Lestari',
    kind: 'personal',
    role: 'manage',
    state: 'connected',
    error_code: null,
    unread: 2,
    last_sync: '2026-12-04 02:41:00',
    sync: { state: 'done', imported: 640, pending: 0, percent: 100, skipped: 0 },
    automation: { allowed: false, by_company: false, readable: false, may_change: true, changed_at: null, changed_by: null },
    ...change,
  };
}

const page: ThreadPage = {
  total: 2,
  offset: 0,
  counts: { unread: 1 },
  threads: [
    { id: 88, subject: 'Follow-up meeting', snippet: 'Please confirm', from: 'Ayu Hapsari', partner: { id: 5, name: 'Ayu Hapsari', company: 'Example Warehouse' }, date: '2026-12-04 02:32:00', unread: 1, count: 1, attachments: false, starred: false },
    { id: 89, subject: 'October invoice', snippet: 'Attached', from: 'finance@kaitech.io', partner: null, date: '2026-12-03 02:32:00', unread: 0, count: 2, attachments: true, starred: false },
  ],
};

const thread = (change: Partial<EmailThread> = {}): EmailThread => ({
  thread: page.threads[0],
  mailbox_id: 12,
  may_reply: true,
  messages: [
    { id: 300, from_name: 'Dewi', from_email: 'dewi@kaitech.example', to: ['ayu@warehouse.example'], cc: [], date: '2026-12-03 01:00:00', direction: 'out', read: true, body_html: '', body_text: 'Can we meet again?', attachments: [] },
    {
      id: 301,
      from_name: 'Ayu Hapsari',
      from_email: 'ayu@warehouse.example',
      to: ['dewi@kaitech.example'],
      cc: [],
      date: '2026-12-04 02:32:00',
      direction: 'in',
      read: true,
      body_html: '<p>Please <b>confirm</b> Tuesday.</p>',
      body_text: '',
      attachments: [{ id: 77, name: 'agenda.pdf', mimetype: 'application/pdf', size: 1153434 }],
    },
  ],
  ...change,
});

beforeEach(() => {
  mockStore.clear();
  mockData.clear();
  mockAsked.length = 0;
  Object.values(mockApi).forEach((fn) => fn.mockReset());
  mockRouter.push.mockClear();
  mockRouter.replace.mockClear();
  mockRouter.back.mockClear();
  mockConfirm = true;
  mockWindow = null;
});

describe('Email · Hubungkan', () => {
  it('opens when nothing is connected, and names a refused password on the password field', async () => {
    mockData.set('email.mailboxes', { mailboxes: [], max_attachment_bytes: 10 });
    mockApi.connect.mockRejectedValueOnce(new ApiError('email_login_failed', 400));
    await render(framed(<EmailHome />));
    expect(screen.getByTestId('email-connect')).toBeTruthy();
    expect(screen.getByTestId('email-connect-submit').props.accessibilityState.disabled).toBe(true);
    await fireEvent.changeText(screen.getByTestId('email-connect-address'), 'dewi@kaitech.example');
    await fireEvent.changeText(screen.getByTestId('email-connect-password'), 'wrong');
    await fireEvent.press(screen.getByTestId('email-connect-submit'));
    expect(mockApi.connect).toHaveBeenCalledWith(expect.objectContaining({ id: 'u1_a' }), 'dewi@kaitech.example', 'wrong');
    expect(screen.getByTestId('email-connect-password-error')).toHaveTextContent('The email server refused this password', { exact: false });
    expect(mockRouter.replace).not.toHaveBeenCalled();
  });

  it('remembers the new mailbox, and a reconnect returns to the inbox it came from', async () => {
    mockApi.connect.mockResolvedValueOnce(mailbox({ id: 14, sync: { state: 'syncing', imported: 0, pending: 0, percent: null, skipped: 0 } }));
    await render(framed(<ConnectScreen email="dewi@kaitech.example" />));
    expect(screen.getByTestId('email-connect-address').props.value).toBe('dewi@kaitech.example');
    await fireEvent.changeText(screen.getByTestId('email-connect-password'), 'right');
    await fireEvent.press(screen.getByTestId('email-connect-submit'));
    expect(mockStore.get('email.mailbox.u1_a')).toBe('14');
    expect(mockRouter.back).toHaveBeenCalled();
  });

  it('says how long to wait after too many refused passwords', async () => {
    mockData.set('email.mailboxes', { mailboxes: [], max_attachment_bytes: 10 });
    mockApi.connect.mockRejectedValueOnce(new ApiError('email_login_cooldown', 429, null, null, { error_code: 'email_login_cooldown', retry_after: 240 }));
    await render(framed(<EmailHome />));
    await fireEvent.changeText(screen.getByTestId('email-connect-address'), 'dewi@kaitech.example');
    await fireEvent.changeText(screen.getByTestId('email-connect-password'), 'x');
    await fireEvent.press(screen.getByTestId('email-connect-submit'));
    expect(screen.getByTestId('email-connect-password-error')).toHaveTextContent('Try again in 4 min.', { exact: false });
  });
});

describe('Email · Kotak masuk', () => {
  it('lists threads with the sender, company and unread mark, and opens one', async () => {
    mockData.set('email.mailboxes', { mailboxes: [mailbox()], max_attachment_bytes: 10 });
    mockData.set('email.threads.12.all.', page);
    await render(framed(<EmailHome />));
    expect(screen.getByText('Ayu Hapsari · Example Warehouse')).toBeTruthy();
    expect(screen.getByTestId('email-unread-88')).toBeTruthy();
    expect(screen.queryByTestId('email-unread-89')).toBeNull();
    expect(screen.getByTestId('email-filter-unread')).toHaveTextContent('Unread 1');
    await fireEvent.press(screen.getByTestId('email-thread-88'));
    expect(mockRouter.push).toHaveBeenCalledWith({ pathname: '/email/thread/[id]', params: { id: '88' } });
  });

  it('asks the server for the chosen filter and says when it is empty', async () => {
    mockData.set('email.mailboxes', { mailboxes: [mailbox()], max_attachment_bytes: 10 });
    mockData.set('email.threads.12.all.', page);
    mockData.set('email.threads.12.sent.', { total: 0, offset: 0, threads: [], counts: { unread: 1 } });
    await render(framed(<EmailHome />));
    await fireEvent.press(screen.getByTestId('email-filter-sent'));
    expect(mockAsked).toContain('email.threads.12.sent.');
    expect(screen.getByText('No sent email yet')).toBeTruthy();
  });

  it('shows sync progress instead of the filters while the first sync runs', async () => {
    mockData.set('email.mailboxes', { mailboxes: [mailbox({ sync: { state: 'syncing', imported: 600, pending: 640, percent: 48, skipped: 0 } })], max_attachment_bytes: 10 });
    await render(framed(<EmailHome />));
    expect(screen.getByTestId('email-sync')).toHaveTextContent('Syncing 1,240 emails', { exact: false });
    expect(screen.getByTestId('email-sync')).toHaveTextContent('48%', { exact: false });
    expect(screen.queryByTestId('email-filters')).toBeNull();
    expect(screen.getByTestId('email-list-loading', { includeHiddenElements: true })).toBeTruthy();
  });

  it('keeps the pages loaded below the first when the first page comes back as a new but equal answer', async () => {
    const row = (id: number) => ({ ...page.threads[1], id, unread: 0 });
    const first = { total: 60, offset: 0, counts: { unread: 0 }, threads: Array.from({ length: 30 }, (_, index) => row(index + 1)) };
    mockData.set('email.mailboxes', { mailboxes: [mailbox()], max_attachment_bytes: 10 });
    mockData.set('email.threads.12.all.', first);
    mockApi.threads.mockResolvedValueOnce({ ...first, offset: 30, threads: Array.from({ length: 30 }, (_, index) => row(index + 31)) });
    const view = await render(framed(<EmailHome />));
    await act(async () => mockList.onEndReached?.());
    expect(mockApi.threads).toHaveBeenCalledWith(expect.anything(), 12, 'all', '', 30, 30);
    expect(mockList.data).toHaveLength(60);
    mockData.set('email.threads.12.all.', { ...first, threads: first.threads.map((one) => ({ ...one })) });
    await view.rerender(framed(<EmailHome />));
    expect(mockList.data).toHaveLength(60);
  });

  it('asks to connect again when the email password changed, and hides Write on a read-only mailbox', async () => {
    mockData.set('email.mailboxes', { mailboxes: [mailbox({ state: 'error', error_code: 'email_login_failed', role: 'read' })], max_attachment_bytes: 10 });
    mockData.set('email.threads.12.all.', page);
    await render(framed(<EmailHome />));
    await fireEvent.press(screen.getByTestId('email-reconnect'));
    expect(mockRouter.push).toHaveBeenCalledWith({ pathname: '/email/connect', params: { email: 'dewi@kaitech.example' } });
    expect(screen.queryByTestId('email-write')).toBeNull();
  });
});

describe('Email on a landscape tablet (figcraft Tablet · Email)', () => {
  it('connects from a centred 460 dp card with its button inside, as figcraft Tablet · Hubungkan email', async () => {
    mockWindow = 'expanded';
    mockData.set('email.mailboxes', { mailboxes: [], max_attachment_bytes: 10 });
    await render(framed(<EmailHome />));
    const form = screen.getByTestId('email-connect-form');
    const style = Object.assign({}, ...[form.props.style].flat(3).filter(Boolean));
    expect(style).toMatchObject({ width: 460, padding: 28, borderRadius: 16 });
    expect(within(form).getByTestId('email-connect-submit')).toBeTruthy();
    expect(screen.getAllByTestId('email-connect-submit')).toHaveLength(1);
  });

  it('lists at 420 dp beside the reading pane, opens a thread in place, and writes from the header instead of a floating button', async () => {
    mockWindow = 'expanded';
    mockData.set('email.mailboxes', { mailboxes: [mailbox()], max_attachment_bytes: 10 });
    mockData.set('email.threads.12.all.', page);
    mockData.set('email.thread.88', thread());
    await render(framed(<EmailHome />));
    expect(Object.assign({}, ...[screen.getByTestId('pane-list').props.style].flat(3).filter(Boolean)).width).toBe(420);
    expect(screen.getByTestId('email-pick-thread')).toHaveTextContent('Choose an email to read it here.');
    expect(screen.getByTestId('email-write').props.accessibilityRole).toBe('button');
    expect(screen.queryByTestId('email-write-surface')).toBeNull();
    await fireEvent.press(screen.getByTestId('email-thread-88'));
    expect(mockRouter.push).not.toHaveBeenCalled();
    expect(screen.getByTestId('email-thread-88').props.accessibilityState).toEqual({ selected: true });
    expect(screen.getByTestId('email-message-body-301')).toHaveTextContent('Please confirm Tuesday.');
    await fireEvent.press(screen.getByTestId('email-reply'));
    expect(mockRouter.push).toHaveBeenCalledWith({ pathname: '/email/compose', params: { mode: 'reply', message: '301' } });
    await fireEvent.press(screen.getByTestId('email-write'));
    expect(mockRouter.push).toHaveBeenLastCalledWith({ pathname: '/email/compose', params: { mode: 'new', mailbox: '12' } });
  });
});

describe('Email · Baca', () => {
  it('opens the latest message, reads html as text, and replies to it', async () => {
    mockData.set('email.mailboxes', { mailboxes: [mailbox()], max_attachment_bytes: 10 });
    mockData.set('email.thread.88', thread());
    await render(framed(<ThreadScreen id={88} />));
    expect(screen.getByTestId('email-message-body-301')).toHaveTextContent('Please confirm Tuesday.');
    expect(screen.queryByTestId('email-message-body-300')).toBeNull();
    expect(screen.getByText('ayu@warehouse.example · to me')).toBeTruthy();
    expect(screen.getByTestId('email-file-77')).toHaveTextContent('agenda.pdf', { exact: false });
    await fireEvent.press(screen.getByTestId('email-reply'));
    expect(mockRouter.push).toHaveBeenCalledWith({ pathname: '/email/compose', params: { mode: 'reply', message: '301' } });
    await fireEvent.press(screen.getByTestId('email-make-task'));
    expect(screen.getByTestId('schedule')).toHaveTextContent('Follow-up meeting');
  });

  it('offers no reply when the mailbox only lets this person read', async () => {
    mockData.set('email.thread.88', thread({ may_reply: false }));
    await render(framed(<ThreadScreen id={88} />));
    expect(screen.queryByTestId('email-thread-actions')).toBeNull();
  });
});

describe('Email · Tulis', () => {
  const start = { mailbox_id: 12, mode: 'reply' as const, message_id: 301, to: ['ayu@warehouse.example'], cc: [], subject: 'Re: Follow-up meeting', attachments: [] };

  it('sends the reply once per key and keeps the key when the same email is sent again', async () => {
    mockApi.composeStart.mockResolvedValue(start);
    mockApi.send.mockRejectedValueOnce(new ApiError('email_server_unreachable', 502)).mockResolvedValueOnce({ thread_id: 88, message_id: 305, replayed: false });
    await render(framed(<ComposeScreen mode="reply" message={301} />));
    await act(async () => undefined);
    await fireEvent.changeText(screen.getByTestId('email-body'), 'Tuesday at 10.00 works.');
    await fireEvent.press(screen.getByTestId('email-send'));
    expect(screen.getByTestId('email-compose-error')).toHaveTextContent('cannot be reached', { exact: false });
    await fireEvent.press(screen.getByTestId('email-send'));
    const [first, second] = mockApi.send.mock.calls.map((call) => call[1]);
    expect(first).toMatchObject({ mode: 'reply', message_id: 301, mailbox_id: 12, to: ['ayu@warehouse.example'], subject: 'Re: Follow-up meeting', body: 'Tuesday at 10.00 works.' });
    expect(second.key).toBe(first.key);
    expect(mockRouter.back).toHaveBeenCalled();
  });

  it('refuses to send without a recipient and names an address that is not one', async () => {
    mockApi.composeStart.mockResolvedValue({ ...start, mode: 'new', message_id: null, to: [], subject: '' });
    await render(framed(<ComposeScreen mode="new" mailbox={12} />));
    await act(async () => undefined);
    await fireEvent.press(screen.getByTestId('email-send'));
    expect(screen.getByTestId('email-compose-error')).toHaveTextContent('Add at least one recipient.');
    await fireEvent.changeText(screen.getByTestId('email-to'), 'ayu@warehouse');
    await fireEvent.press(screen.getByTestId('email-send'));
    expect(screen.getByTestId('email-compose-error')).toHaveTextContent('ayu@warehouse is not a valid email address.');
    expect(mockApi.send).not.toHaveBeenCalled();
  });

  it('does not write the draft back after the email is sent', async () => {
    mockApi.composeStart.mockResolvedValue(start);
    mockApi.send.mockResolvedValueOnce({ thread_id: 88, message_id: 305, replayed: false });
    await render(framed(<ComposeScreen mode="reply" message={301} />));
    await act(async () => undefined);
    await fireEvent.changeText(screen.getByTestId('email-body'), 'Tuesday at 10.00 works.');
    await fireEvent.press(screen.getByTestId('email-send'));
    await act(async () => new Promise((done) => setTimeout(done, 900)));
    expect(mockStore.get('email.draft.u1_a.reply.301')).toBeUndefined();
  });

  it('sends with a new key once Bcc or an attachment changes after a failed send', async () => {
    mockApi.composeStart.mockResolvedValue({ ...start, attachments: [{ id: 90, name: 'a.pdf', mimetype: 'application/pdf', size: 10 }] });
    mockApi.send.mockRejectedValue(new ApiError('email_server_unreachable', 502));
    await render(framed(<ComposeScreen mode="reply" message={301} />));
    await act(async () => undefined);
    await fireEvent.press(screen.getByTestId('email-send'));
    await fireEvent.press(screen.getByTestId('email-copies'));
    await fireEvent.changeText(screen.getByTestId('email-bcc'), 'sari@kaitech.io');
    await fireEvent.press(screen.getByTestId('email-send'));
    await fireEvent.press(screen.getByTestId('email-attached-90-remove'));
    await fireEvent.press(screen.getByTestId('email-send'));
    const keys = mockApi.send.mock.calls.map((call) => call[1].key);
    expect(new Set(keys).size).toBe(3);
  });

  it('drops the saved draft once the text is back to what the server proposed', async () => {
    mockApi.composeStart.mockResolvedValue(start);
    await render(framed(<ComposeScreen mode="reply" message={301} />));
    await act(async () => undefined);
    await fireEvent.changeText(screen.getByTestId('email-body'), 'Half written');
    await act(async () => new Promise((done) => setTimeout(done, 900)));
    expect(mockStore.get('email.draft.u1_a.reply.301')).toContain('Half written');
    await fireEvent.changeText(screen.getByTestId('email-body'), '');
    await act(async () => new Promise((done) => setTimeout(done, 900)));
    expect(mockStore.get('email.draft.u1_a.reply.301')).toBeUndefined();
    expect(screen.queryByTestId('email-draft-note')).toBeNull();
  });

  it('keeps a draft that changed only the recipients and subject when it is opened again', async () => {
    mockStore.set('email.draft.u1_a.new.12', JSON.stringify({ to: 'ayu@warehouse.example', cc: '', subject: 'Agenda', body: '', savedAt: 1 }));
    mockApi.composeStart.mockResolvedValue({ ...start, mode: 'new', message_id: null, to: [], subject: '' });
    await render(framed(<ComposeScreen mode="new" mailbox={12} />));
    await act(async () => undefined);
    expect(screen.getByTestId('email-subject').props.value).toBe('Agenda');
    await act(async () => new Promise((done) => setTimeout(done, 900)));
    expect(JSON.parse(mockStore.get('email.draft.u1_a.new.12') ?? 'null')).toMatchObject({ to: 'ayu@warehouse.example', subject: 'Agenda' });
  });

  it('still saves what was typed just before a send that failed', async () => {
    mockApi.composeStart.mockResolvedValue(start);
    mockApi.send.mockRejectedValueOnce(new ApiError('email_server_unreachable', 502));
    await render(framed(<ComposeScreen mode="reply" message={301} />));
    await act(async () => undefined);
    await fireEvent.changeText(screen.getByTestId('email-body'), 'Typed right before sending');
    await fireEvent.press(screen.getByTestId('email-send'));
    await act(async () => new Promise((done) => setTimeout(done, 900)));
    expect(mockStore.get('email.draft.u1_a.reply.301')).toContain('Typed right before sending');
  });

  it('brings back a draft saved on this phone', async () => {
    mockStore.set('email.draft.u1_a.reply.301', JSON.stringify({ to: 'ayu@warehouse.example', cc: '', subject: 'Re: Meeting', body: 'Half written', savedAt: Date.UTC(2026, 11, 4, 2, 44) }));
    mockApi.composeStart.mockResolvedValue(start);
    await render(framed(<ComposeScreen mode="reply" message={301} />));
    await act(async () => undefined);
    expect(screen.getByTestId('email-body').props.value).toBe('Half written');
    expect(screen.getByTestId('email-draft-note')).toBeTruthy();
  });
});

describe('Email · Akun', () => {
  it('lets the owner allow automation, and the company policy overrides the switch', async () => {
    mockData.set('email.mailboxes', { mailboxes: [mailbox()], max_attachment_bytes: 10 });
    mockApi.allowAutomation.mockResolvedValueOnce(mailbox());
    const view = await render(framed(<AccountScreen id={12} />));
    await fireEvent.press(screen.getByTestId('email-automation'));
    expect(mockApi.allowAutomation).toHaveBeenCalledWith(expect.anything(), 12, true);
    mockData.set('email.mailboxes', { mailboxes: [mailbox({ automation: { allowed: false, by_company: true, readable: true, may_change: true, changed_at: null, changed_by: null } })], max_attachment_bytes: 10 });
    await view.rerender(framed(<AccountScreen id={12} />));
    expect(screen.getByTestId('email-automation').props.accessibilityState).toMatchObject({ checked: true, disabled: true });
  });

  it('disconnects only after the person confirms', async () => {
    mockData.set('email.mailboxes', { mailboxes: [mailbox()], max_attachment_bytes: 10 });
    mockApi.disconnect.mockResolvedValue(undefined);
    mockConfirm = false;
    await render(framed(<AccountScreen id={12} />));
    await fireEvent.press(screen.getByTestId('email-disconnect'));
    expect(mockApi.disconnect).not.toHaveBeenCalled();
    mockConfirm = true;
    await fireEvent.press(screen.getByTestId('email-disconnect'));
    expect(mockApi.disconnect).toHaveBeenCalledWith(expect.anything(), 12);
    expect(mockRouter.back).toHaveBeenCalled();
  });
});
