import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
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
jest.mock('react-native-keyboard-controller', () => {
  const { View } = require('react-native');
  return { KeyboardAvoidingView: View, useKeyboardState: (pick: (state: { isVisible: boolean; height: number }) => unknown) => pick({ isVisible: false, height: 0 }) };
});
jest.mock('expo-sqlite/kv-store', () => ({ getItemSync: () => null, setItemSync: () => undefined, removeItemSync: () => undefined }));
const mockPush = jest.fn();
const mockNavigate = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, navigate: mockNavigate, back: jest.fn(), canGoBack: () => true, replace: jest.fn() }),
  useLocalSearchParams: () => ({ id: '7' }),
}));
let mockOnline = true;
const mockSend = jest.fn();
jest.mock('../src/features/chat/chat', () => ({
  useChat: (pick: (state: object) => unknown) => pick({ accountId: 'a', online: mockOnline }),
  send: (...args: unknown[]) => mockSend(...args),
}));
const mockRead = jest.fn();
const mockStop = jest.fn();
const mockFollow = jest.fn();
const mockAnswer = jest.fn();
const mockListeners = new Set<(notice: { ticketId: number }) => void>();
jest.mock('../src/features/chat/tickets', () => ({
  ...jest.requireActual('../src/features/chat/tickets'),
  readTicket: (...args: unknown[]) => mockRead(...args),
  stopTicket: (...args: unknown[]) => mockStop(...args),
  followTicket: (...args: unknown[]) => mockFollow(...args),
  answerQuestion: (...args: unknown[]) => mockAnswer(...args),
  onTicketNotice: (listener: (notice: { ticketId: number }) => void) => {
    mockListeners.add(listener);
    return () => mockListeners.delete(listener);
  },
}));
const mockDialog = jest.fn();
jest.mock('../src/ui/dialog', () => ({ ...jest.requireActual('../src/ui/dialog'), openDialog: (spec: unknown) => mockDialog(spec) }));

require('../src/i18n');
const { TicketScreen } = require('../src/features/chat/TicketScreen') as typeof import('../src/features/chat/TicketScreen');
const { ticketFrom } = jest.requireActual('../src/features/chat/tickets') as typeof import('../src/features/chat/tickets');

const raw = {
  id: 7,
  number: 'TK-7',
  name: 'Review pembelian',
  summary: 'Tinjau alur PO',
  state: 'blocked',
  requester: 'Ani',
  agent: 'Coworker',
  programme: 'Gudang Contoh',
  channel_id: 4,
  card_message_id: 90,
  opened_at: '2026-12-04 05:00:00',
  thread: 'Gudang',
  member: true,
  checkpoints: [{ id: 1, seq: 1, kind: 'progress', body: 'Membaca PO', actor: 'Coworker', at: '2026-12-04 05:01:00' }],
  questions: [{ id: 11, question: 'Proses mana dulu?', recommendation: 'Pembelian', options: [{ id: 1, label: 'Pembelian', recommended: true }, { id: 2, label: 'Penjualan' }], state: 'open' }],
  answerers: ['Ani'],
  can_decide: true,
  can_stop: true,
  can_follow: true,
  following: false,
  linked: [{ id: 3, number: 'TK-3', name: 'Stok' }, { id: 4, number: 'TK-4', name: false }],
  live_turn_ids: [],
};
const frame = { x: 0, y: 0, width: 360, height: 800 };
const insets = { top: 24, right: 0, bottom: 24, left: 0 };
const show = () => render(<SafeAreaProvider initialMetrics={{ frame, insets }}><TicketScreen /></SafeAreaProvider>);

beforeEach(() => {
  mockOnline = true;
  for (const mock of [mockPush, mockNavigate, mockSend, mockRead, mockStop, mockFollow, mockAnswer, mockDialog]) mock.mockReset();
  mockListeners.clear();
});

test('shows the ticket as a full screen: title, status in words, who and where it came from, timeline and related tickets', async () => {
  mockRead.mockResolvedValue({ ticket: ticketFrom(raw) });
  await show();
  await waitFor(() => screen.getByTestId('ticket-screen-7'));
  expect(screen.getByText('Review pembelian')).toBeTruthy();
  expect(screen.getByTestId('ticket-state-blocked')).toHaveTextContent('Waiting for a decision');
  const facts = screen.getByTestId('ticket-facts');
  for (const shown of ['Ani', 'Coworker', 'Gudang', 'Gudang Contoh']) expect(facts).toHaveTextContent(shown, { exact: false });
  expect(screen.getByTestId('ticket-step-1')).toHaveTextContent('Membaca PO', { exact: false });
  await fireEvent.press(screen.getByTestId('ticket-linked-3'));
  expect(mockPush).toHaveBeenCalledWith({ pathname: '/ticket/[id]', params: { id: '3' } });
  expect(screen.getByTestId('ticket-linked-4').props.accessibilityState?.disabled).toBe(true);
});

test('an open question shows the Coworker recommendation and answering goes to the server', async () => {
  mockRead.mockResolvedValue({ ticket: ticketFrom(raw) });
  mockAnswer.mockResolvedValue({ ok: true, value: ticketFrom({ ...raw, state: 'progress', questions: [] }) });
  await show();
  await waitFor(() => screen.getByTestId('ticket-question-11'));
  expect(screen.getByTestId('ticket-question-11')).toHaveTextContent('Recommended: Pembelian', { exact: false });
  await fireEvent.press(screen.getByTestId('ticket-answer-11'));
  await act(async () => fireEvent.press(screen.getByTestId('ticket-option-1')));
  expect(mockAnswer).toHaveBeenCalledWith(11, 1);
  expect(screen.getByTestId('ticket-state-progress')).toBeTruthy();
});

test('Stop asks first; keeping the ticket sends nothing, confirming stops it on the server', async () => {
  mockRead.mockResolvedValue({ ticket: ticketFrom(raw) });
  mockDialog.mockResolvedValueOnce({ key: 'keep', text: '' });
  await show();
  await waitFor(() => screen.getByTestId('ticket-stop'));
  await act(async () => fireEvent.press(screen.getByTestId('ticket-stop')));
  expect(mockDialog).toHaveBeenCalledWith(expect.objectContaining({ danger: true }));
  expect(mockStop).not.toHaveBeenCalled();
  mockDialog.mockResolvedValueOnce({ key: 'stop', text: '' });
  mockStop.mockResolvedValueOnce({ ok: true, value: ticketFrom({ ...raw, state: 'cancelled', can_stop: false }) });
  await act(async () => fireEvent.press(screen.getByTestId('ticket-stop')));
  expect(mockStop).toHaveBeenCalledWith(7);
  expect(screen.getByTestId('ticket-state-cancelled')).toBeTruthy();
});

test('a refused Stop says why instead of pretending', async () => {
  mockRead.mockResolvedValue({ ticket: ticketFrom(raw) });
  mockDialog.mockResolvedValueOnce({ key: 'stop', text: '' });
  mockStop.mockResolvedValueOnce({ ok: false, code: 'forbidden', detail: 'Only Ani or an admin can stop this ticket.' });
  await show();
  await waitFor(() => screen.getByTestId('ticket-stop'));
  await act(async () => fireEvent.press(screen.getByTestId('ticket-stop')));
  expect(screen.getByTestId('ticket-error')).toHaveTextContent('Only Ani or an admin can stop this ticket.');
});

test('Follow toggles on the server', async () => {
  mockRead.mockResolvedValue({ ticket: ticketFrom(raw) });
  mockFollow.mockResolvedValueOnce({ ok: true, value: ticketFrom({ ...raw, following: true }) });
  await show();
  await waitFor(() => screen.getByTestId('ticket-follow'));
  await act(async () => fireEvent.press(screen.getByTestId('ticket-follow')));
  expect(mockFollow).toHaveBeenCalledWith(7, true);
  expect(screen.getByTestId('ticket-follow')).toHaveTextContent('Stop following');
});

test('a correction goes to the ticket card thread as a reply, so the Coworker reads it on the same ticket', async () => {
  mockRead.mockResolvedValue({ ticket: ticketFrom(raw) });
  mockSend.mockResolvedValueOnce('key-1');
  await show();
  await waitFor(() => screen.getByTestId('ticket-correction'));
  expect(screen.queryByTestId('ticket-correction-send')).toBeNull();
  await fireEvent.changeText(screen.getByTestId('ticket-correction'), '  Pakai gudang B  ');
  await act(async () => fireEvent.press(screen.getByTestId('ticket-correction-send')));
  expect(mockSend).toHaveBeenCalledWith({ channelId: 4, text: 'Pakai gudang B', parentId: 90, mentions: [], files: [] });
  expect(screen.getByTestId('ticket-correction').props.value).toBe('');
});

test('a reader who is not in the conversation gets no correction field and can open the chat instead', async () => {
  mockRead.mockResolvedValue({ ticket: ticketFrom({ ...raw, member: false, can_stop: false, can_follow: false, can_decide: false }) });
  await show();
  await waitFor(() => screen.getByTestId('ticket-actions'));
  expect(screen.queryByTestId('ticket-correction')).toBeNull();
  await fireEvent.press(screen.getByTestId('ticket-chat'));
  expect(mockNavigate).toHaveBeenCalledWith({ pathname: '/', params: { channel: '4', message: '90' } });
});

test('a ticket the reader may no longer read says so, and a live notice that finds it gone does the same', async () => {
  mockRead.mockResolvedValueOnce({ gone: true });
  const view = await show();
  await waitFor(() => screen.getByTestId('ticket-gone-empty'));
  await view.unmount();
  mockRead.mockResolvedValueOnce({ ticket: ticketFrom(raw) });
  await show();
  await waitFor(() => screen.getByTestId('ticket-screen-7'));
  mockRead.mockResolvedValueOnce({ gone: true });
  await act(async () => mockListeners.forEach((listener) => listener({ ticketId: 7 })));
  expect(screen.getByTestId('ticket-gone-empty')).toBeTruthy();
});

test('a failed load offers Try again', async () => {
  mockRead.mockResolvedValueOnce(null).mockResolvedValueOnce({ ticket: ticketFrom(raw) });
  await show();
  await waitFor(() => screen.getByTestId('ticket-failed-error'));
  await act(async () => fireEvent.press(screen.getByText('Try again')));
  await waitFor(() => screen.getByTestId('ticket-screen-7'));
});

test('offline, deciding buttons say they need a connection', async () => {
  mockOnline = false;
  mockRead.mockResolvedValue({ ticket: ticketFrom(raw) });
  await show();
  await waitFor(() => screen.getByTestId('ticket-offline'));
  expect(screen.getByTestId('ticket-stop').props.accessibilityState?.disabled).toBe(true);
});
