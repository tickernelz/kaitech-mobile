import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import type { BotAction } from '../src/features/chat/kaibot';

const mockBotActions = jest.fn();
const mockDecide = jest.fn();
let mockListener: ((notification: { id: number; type: string; payload: unknown }) => void) | null = null;

jest.mock('../src/features/chat/kaibot', () => ({
  ...jest.requireActual('../src/features/chat/kaibot'),
  botActions: (ids: number[]) => mockBotActions(ids),
  decideBotAction: (id: number, agree: boolean) => mockDecide(id, agree),
}));
jest.mock('../src/features/chat/chat', () => ({
  chatClient: () => ({ account: { id: 'u1_a' } }),
  onRealtimeNotifications: (listener: typeof mockListener) => {
    mockListener = listener;
    return () => {
      mockListener = null;
    };
  },
}));
jest.mock('react-native-worklets', () => ({ scheduleOnRN: (fn: (...args: unknown[]) => void, ...args: unknown[]) => fn(...args) }));
jest.mock('react-native-reanimated', () => {
  const { View: Plain } = require('react-native');
  const chain = (): unknown => new Proxy(() => undefined, { get: () => chain(), apply: () => chain() });
  return {
    __esModule: true,
    default: { View: Plain, Text: require('react-native').Text },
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
    useReducedMotion: () => true,
    FadeIn: chain(),
    withSpring: (value: unknown) => value,
    withTiming: (value: unknown) => value,
    interpolateColor: (_: number, __: number[], colors: string[]) => colors[1],
  };
});
jest.mock('../src/features/chat/ui/MessageBubble', () => ({ MessageLane: ({ children }: { children: unknown }) => children }));
jest.mock('../src/ui/haptic', () => ({ haptic: { send: () => undefined, tick: () => undefined } }));
jest.mock('../src/theme/reduceMotion', () => ({ useReduceMotion: () => true }));
jest.mock('expo-sqlite/kv-store', () => ({ getItemSync: () => null, setItemSync: () => undefined, removeItemSync: () => undefined }));
jest.mock('../src/api/odoo', () => ({ route: jest.fn(), rpc: jest.fn(), bearer: jest.fn(), ApiError: class extends Error {}, onSessionOpened: jest.fn() }));

require('../src/i18n');
const { botActionFrom, botActionsFrom, botActionNotice } = jest.requireActual('../src/features/chat/kaibot') as typeof import('../src/features/chat/kaibot');
const { KaiBotCard, useBotActions } = require('../src/features/chat/ui/KaiBotCard') as typeof import('../src/features/chat/ui/KaiBotCard');
const { featuresFromSession } = require('../src/features/chat/features') as typeof import('../src/features/chat/features');
const { conversationFrom } = require('../src/features/chat/odoo') as typeof import('../src/features/chat/odoo');
const { directoryFrom } = require('../src/features/chat/directory') as typeof import('../src/features/chat/directory');

const raw = {
  id: 9,
  kind: 'task.create',
  state: 'prepared',
  title: 'Weekly report',
  lines: ['Budi Santoso · Sun 6 Dec 2026, 17.00 · Sample Warehouse'],
  deadline: '2026-12-06 10:00:00',
  can_decide: true,
  record: null,
  error: null,
  expires_at: '2026-12-06 02:00:00',
};
const card = (extra: Partial<BotAction> = {}): BotAction => ({ ...(botActionFrom(raw) as BotAction), ...extra });

describe('KaiBot contract', () => {
  it('reads a card as lab0 sends it and drops shapes it does not know', () => {
    expect(botActionFrom(raw)).toEqual({ id: 9, kind: 'task.create', state: 'prepared', title: 'Weekly report', lines: [raw.lines[0]], canDecide: true, record: null, error: null });
    expect(botActionFrom({ ...raw, record: { model: 'project.task', id: 4, url: '/odoo/project.task/4' }, state: 'done' })?.record).toEqual({ model: 'project.task', id: 4 });
    expect(botActionFrom({ ...raw, kind: 'mail.send' })).toBeNull();
    expect(botActionFrom({ ...raw, state: 'running' })).toBeNull();
    expect(botActionFrom(null)).toBeNull();
  });

  it('answers every asked message, with no card where lab0 left it out', () => {
    expect(botActionsFrom({ '5': raw }, [5, 6])).toEqual(new Map([[5, card()], [6, null]]));
    expect(botActionsFrom('oops', [5])).toEqual(new Map([[5, null]]));
  });

  it('asks for more than 200 replies in pages of 200 so no card is dropped', async () => {
    const { route } = jest.requireMock('../src/api/odoo') as { route: jest.Mock };
    route.mockImplementation(async (_account: unknown, _path: string, params: { message_ids: number[] }) => Object.fromEntries(params.message_ids.map((id) => [String(id), { ...raw, id }])));
    const { botActions: actual } = jest.requireActual('../src/features/chat/kaibot') as typeof import('../src/features/chat/kaibot');
    const ids = Array.from({ length: 201 }, (_, index) => index + 1);
    const result = await actual(ids);
    expect(route.mock.calls.map((call) => (call[2] as { message_ids: number[] }).message_ids.length)).toEqual([200, 1]);
    expect(result.ok && result.value.get(201)?.id).toBe(201);
    route.mockReset();
  });

  it('reads the bus notice and the identity, directory role and conversation flag', () => {
    expect(botActionNotice({ message_id: 5, action: raw })).toEqual({ messageId: 5, action: card() });
    expect(botActionNotice({ message_id: 5, action: { id: 1 } })).toBeNull();
    expect(featuresFromSession({ storeData: { Store: { kaitech_chat_kaibot_partner_id: 77 } } }).kaibotPartnerId).toBe(77);
    expect(featuresFromSession({ storeData: { Store: {} } }).kaibotPartnerId).toBeNull();
    expect(directoryFrom({ people: [{ partner_id: 77, name: 'KaiBot', role: 'KaiBot' }] })[0].role).toBe('KaiBot');
    expect(conversationFrom({ id: 3, type: 'chat', name: 'KaiBot', activity_at: '2026-12-05 01:00:00', bot: 'kaibot' })?.bot).toBe('kaibot');
    expect(conversationFrom({ id: 3, type: 'chat', name: 'Budi', activity_at: '2026-12-05 01:00:00', bot: 'other' })?.bot).toBeNull();
  });
});

describe('one KaiBot in New conversation', () => {
  const person = (partner_id: number, name: string, role: string, programme = '') => ({ partner_id, name, role, programme });

  it('keeps the KaiBot entry and drops the house bot rows listed next to it', () => {
    const people = directoryFrom({ people: [person(90, 'KaiBot', 'Coworker', 'Gudang'), person(90, 'KaiBot', 'Coworker', 'Retail'), person(77, 'KaiBot', 'KaiBot'), person(8, 'Khusnul', 'Lead', 'Gudang')] });
    expect(people.map((row) => [row.partnerId, row.role])).toEqual([
      [77, 'KaiBot'],
      [8, 'Lead'],
    ]);
  });

  it('keeps a single house bot row when the server has no KaiBot, and no bot row when it lists none', () => {
    expect(directoryFrom({ people: [person(90, 'KaiBot', 'Coworker', 'Gudang'), person(90, 'KaiBot', 'Coworker', 'Retail')] }).map((row) => row.programme)).toEqual(['Gudang']);
    expect(directoryFrom({ people: [person(8, 'Khusnul', 'Lead')] }).map((row) => row.role)).toEqual(['Lead']);
    expect(directoryFrom({ people: [] })).toEqual([]);
  });
});

function Probe({ messageId, onOpen = () => undefined }: { messageId: number; onOpen?: (record: { model: string; id: number }) => void }) {
  const store = useBotActions(true);
  if (!store) return null;
  store.want([messageId]);
  return <KaiBotCard store={store} messageId={messageId} onOpen={onOpen} />;
}

beforeEach(() => {
  mockBotActions.mockReset();
  mockDecide.mockReset();
});

describe('KaiBot card', () => {
  it('lets the asker create the prepared task and then open it', async () => {
    mockBotActions.mockResolvedValue({ ok: true, value: new Map([[5, card()]]) });
    mockDecide.mockResolvedValue({ ok: true, value: card({ state: 'done', canDecide: false, record: { model: 'project.task', id: 4 } }) });
    const onOpen = jest.fn();
    await render(<Probe messageId={5} onOpen={onOpen} />);
    await waitFor(() => expect(screen.getByTestId('kaibot-card-9')).toBeTruthy());
    expect(screen.getByText('Not created')).toBeTruthy();
    expect(screen.getByTestId('kaibot-note-9')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('kaibot-confirm-9'));
    expect(mockDecide).toHaveBeenCalledWith(9, true);
    await waitFor(() => expect(screen.getByText('Created')).toBeTruthy());
    expect(screen.queryByTestId('kaibot-confirm-9')).toBeNull();
    expect(screen.queryByTestId('kaibot-note-9')).toBeNull();
    await fireEvent.press(screen.getByTestId('kaibot-open-9'));
    expect(onOpen).toHaveBeenCalledWith({ model: 'project.task', id: 4 });
  });

  it('draws the KaiBot · Konfirmasi card: 15/21 title, 44 dp buttons and the note 10 dp below with the shield on top', async () => {
    mockBotActions.mockResolvedValue({ ok: true, value: new Map([[5, card()]]) });
    await render(<Probe messageId={5} />);
    await waitFor(() => expect(screen.getByTestId('kaibot-card-9')).toBeTruthy());
    expect(StyleSheet.flatten(screen.getByTestId('kaibot-title-9').props.style)).toMatchObject({ fontSize: 15, lineHeight: 21 });
    expect(StyleSheet.flatten(screen.getByTestId('kaibot-confirm-9').props.style)).toMatchObject({ minHeight: 42 });
    expect(StyleSheet.flatten(screen.getByTestId('kaibot-cancel-9').props.style)).toMatchObject({ minHeight: 42 });
    expect(screen.getByTestId('kaibot-confirm-9').props.hitSlop).toEqual({ top: 2, bottom: 2 });
    expect(StyleSheet.flatten(screen.getByTestId('kaibot-note-9').props.style)).toMatchObject({ alignItems: 'flex-start', gap: 10, paddingVertical: 10, paddingHorizontal: 12 });
    expect(StyleSheet.flatten(screen.getByTestId('kaibot-card-9').parent?.props.style)).toMatchObject({ gap: 10 });
  });

  it('cancels, and shows the refusal in its own words when a decision fails', async () => {
    mockBotActions.mockResolvedValue({ ok: true, value: new Map([[5, card()]]) });
    mockDecide.mockResolvedValue({ ok: false, code: 'forbidden', detail: null });
    await render(<Probe messageId={5} />);
    await waitFor(() => expect(screen.getByTestId('kaibot-cancel-9')).toBeTruthy());
    await fireEvent.press(screen.getByTestId('kaibot-cancel-9'));
    expect(mockDecide).toHaveBeenCalledWith(9, false);
    await waitFor(() => expect(screen.getByTestId('kaibot-error-9')).toBeTruthy());
    expect(screen.getByTestId('kaibot-confirm-9')).toBeTruthy();
  });

  it('shows no buttons to someone who cannot decide, and the server error of a failed card', async () => {
    mockBotActions.mockResolvedValue({ ok: true, value: new Map([[5, card({ canDecide: false })], [6, card({ id: 10, state: 'failed', canDecide: false, error: 'You may not create tasks in this project.' })]]) });
    await render(<Probe messageId={5} />);
    await waitFor(() => expect(screen.getByTestId('kaibot-card-9')).toBeTruthy());
    expect(screen.queryByTestId('kaibot-confirm-9')).toBeNull();
    await render(<Probe messageId={6} />);
    await waitFor(() => expect(screen.getByText('You may not create tasks in this project.')).toBeTruthy());
    expect(screen.getByText('Failed')).toBeTruthy();
  });

  it('draws nothing for a reply without a card or when the read fails', async () => {
    mockBotActions.mockResolvedValue({ ok: false, code: 'network', detail: null });
    await render(<Probe messageId={5} />);
    await act(async () => new Promise((resolve) => setTimeout(resolve, 200)));
    expect(screen.queryByTestId('kaibot-card-9')).toBeNull();
  });

  it('follows a decision made on another device through the bus', async () => {
    mockBotActions.mockResolvedValue({ ok: true, value: new Map([[5, card()]]) });
    await render(<Probe messageId={5} />);
    await waitFor(() => expect(screen.getByText('Not created')).toBeTruthy());
    await act(async () => mockListener?.({ id: 1, type: 'kaitech_chat.bot_action', payload: { message_id: 5, action: { ...raw, state: 'cancelled', can_decide: false } } }));
    expect(screen.getByText('Cancelled')).toBeTruthy();
    expect(screen.queryByTestId('kaibot-confirm-9')).toBeNull();
  });
});
