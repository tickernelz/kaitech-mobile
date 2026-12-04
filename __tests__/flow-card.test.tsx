import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { createElement, type ReactNode } from 'react';
import { ApiError } from '../src/api/odoo';
import { AppError } from '../src/auth/errors';
import { KtBlockView } from '../src/features/discovery/KtBlockView';
import { ThreadContext, type BlockReads, type Thread } from '../src/features/discovery/kt/place';
import { cardFrom, flowRef, pressesOf, type FlowCard } from '../src/features/flow/card';

require('../src/i18n');

const mockPress = jest.fn();
const mockRead = jest.fn();
const mockReadFlow = jest.fn();
const mockPush = jest.fn();
const mockDownload = jest.fn();
const mockShare = jest.fn();

jest.mock('expo-sqlite/kv-store', () => ({ __esModule: true, default: { getItemSync: () => null, setItemSync: () => undefined, removeItemSync: () => undefined } }));
jest.mock('expo-haptics', () => ({ notificationAsync: () => Promise.resolve(), NotificationFeedbackType: { Success: 'success' } }));
jest.mock('expo-sharing', () => ({ isAvailableAsync: () => Promise.resolve(true), shareAsync: (...args: unknown[]) => mockShare(...args) }));
jest.mock('expo-clipboard', () => ({ setStringAsync: () => Promise.resolve() }));
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush, replace: jest.fn(), back: jest.fn() }) }));
jest.mock('../src/theme/reduceMotion', () => ({ useReduceMotion: () => true }));
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
jest.mock('react-native-reanimated', () => {
  const { View } = require('react-native');
  const chain = (): unknown => new Proxy(() => undefined, { get: () => chain(), apply: () => chain() });
  return { __esModule: true, default: { View }, Easing: chain(), useReducedMotion: () => true, useSharedValue: (value: unknown) => ({ get: () => value, set: () => undefined, value }), useAnimatedStyle: (style: () => object) => style(), withTiming: (value: unknown) => value };
});
jest.mock('react-native-gesture-handler', () => {
  const { View } = require('react-native');
  const gesture = () => ({});
  return {
    GestureDetector: ({ children }: { children: unknown }) => <View>{children as never}</View>,
    usePanGesture: gesture,
    usePinchGesture: gesture,
    useTapGesture: gesture,
    useSimultaneousGestures: gesture,
    useExclusiveGestures: gesture,
  };
});
jest.mock('react-native-worklets', () => ({ scheduleOnRN: () => undefined }));
jest.mock('../src/api/odoo', () => {
  const actual = jest.requireActual('../src/api/odoo');
  return { ...actual, bearerHeaders: () => Promise.resolve({ Authorization: 'Bearer test' }) };
});
jest.mock('../src/features/chat/files', () => ({ downloadForOpening: (...args: unknown[]) => mockDownload(...args) }));
jest.mock('../src/features/flow/api', () => ({
  pressCard: (...args: unknown[]) => mockPress(...args),
  readCard: (...args: unknown[]) => mockRead(...args),
  readFlowCard: (...args: unknown[]) => mockReadFlow(...args),
  cardFilePath: (id: number) => `/kaitech_mobile/flow/card/${id}/file`,
}));

const account = { id: 'acc-1', origin: 'https://erp.example.com', db: 'lab0' };

function lane(steps: object[]) {
  return { id: 'L5', name: 'Finance', role: 'Finance staff', unit: '', steps };
}

function step(id: number, no: number | null, text: string, extra: object = {}) {
  return { id, no, text, kind: 'step', system: 'odoo', system_name: '', menu_path: '', explanation: '', explained: false, next: [], mark: '', ...extra };
}

const may = { apply: false, rebase: false, undo: false, dismiss: false, lock: false, open: false };

function change(over: Record<string, unknown> = {}) {
  return {
    id: 12,
    kind: 'change',
    state: 'waiting',
    summary: 'Finance checks the bill before paying.',
    programme_id: 3,
    flow: { id: 7, code: 'AP-01', title: 'Vendor payment', status: 'draft', version: 4, locked: null },
    base_version: 4,
    applied_version: 0,
    decided_by: '',
    decided_at: '',
    problem: null,
    may: { ...may, apply: true, dismiss: true, open: true },
    proposal: {
      code: '',
      title: '',
      changes: [{ what: 'step_added', no: 3, text: 'Check the bill', lane: 'Finance', kind: 'step' }],
      preview: {
        status: 'draft',
        lanes: [lane([step(30, 2, 'Receive the bill', { next: [{ no: 3, end: false, flow: '', label: '', kind: 'flow' }] }), step(31, 3, 'Check the bill', { mark: 'added' })])],
        counts: { lanes: 1, steps: 2, decisions: 0, unexplained: 2 },
      },
    },
    ...over,
  };
}

function fence(data: object): string {
  return JSON.stringify({ type: 'flow', summary: 'Here is the change.', ...data });
}

async function draw(raw: string, flows: Record<string, unknown> | null, thread: Partial<Thread> = {}) {
  const reads: BlockReads | null = flows ? { records: {}, files: {}, flows } : null;
  const wrap = ({ children }: { children: ReactNode }) => createElement(ThreadContext.Provider, { value: { account: account as never, origin: account.origin, ...thread } }, children);
  return await render(<KtBlockView raw={raw} turnId={1} seq={1} reads={reads} />, { wrapper: wrap });
}

beforeEach(() => {
  mockPress.mockReset();
  mockRead.mockReset();
  mockReadFlow.mockReset();
  mockPush.mockReset();
  mockDownload.mockReset();
  mockShare.mockReset();
});

describe('flow card payload', () => {
  test('a block names a card or a flow, never both, and a card carries no version', () => {
    expect(flowRef({ card: 12 })).toEqual({ card: 12 });
    expect(flowRef({ flow: 7, version: 3 })).toEqual({ flow: 7, version: 3 });
    expect(flowRef({ flow: 7 })).toEqual({ flow: 7, version: null });
    expect(flowRef({ card: 12, flow: 7 })).toBeNull();
    expect(flowRef({ card: 12, version: 2 })).toBeNull();
    expect(flowRef({ flow: 0 })).toBeNull();
    expect(flowRef({ flow: 7, version: -1 })).toBeNull();
  });

  test('buttons come from may alone', () => {
    const waiting = cardFrom(change()) as FlowCard;
    expect(pressesOf(waiting).map((one) => one.label)).toEqual(['apply', 'dismiss']);
    const conflict = cardFrom(change({ may: { ...may, rebase: true, dismiss: true, open: true } })) as FlowCard;
    expect(pressesOf(conflict).map((one) => [one.act, one.latest])).toEqual([
      ['apply', true],
      ['dismiss', false],
    ]);
    const lock = cardFrom(change({ kind: 'lock', proposal: undefined, flow: { id: 7, code: 'AP-01', title: 'Vendor payment', status: 'explained', version: 6, locked: null }, may: { ...may, lock: true, rebase: true } })) as FlowCard;
    expect(pressesOf(lock)).toEqual([{ act: 'lock', latest: true, label: 'lock', version: 6, main: true }]);
    const imported = cardFrom(change({ kind: 'import', may: { ...may, apply: true, rebase: true } })) as FlowCard;
    expect(pressesOf(imported).map((one) => [one.act, one.latest])).toEqual([['apply', false]]);
    const applied = cardFrom(change({ state: 'applied', may: { ...may, undo: true } })) as FlowCard;
    expect(pressesOf(applied).map((one) => one.label)).toEqual(['undo']);
  });

  test('an unknown kind or a missing id is not a card', () => {
    expect(cardFrom(change({ kind: 'poster' }))).toBeNull();
    expect(cardFrom({ kind: 'change' })).toBeNull();
    expect(cardFrom(null)).toBeNull();
  });
});

describe('flow card in the Coworker chat', () => {
  test('a waiting change shows the Coworker sentence, the change, the lanes and its buttons', async () => {
    await draw(fence({ card: 12 }), { 'card,12': change() });
    expect(screen.getByText('Finance checks the bill before paying.')).toBeTruthy();
    expect(screen.getByText('3. Check the bill in Finance')).toBeTruthy();
    expect(screen.getByTestId('flow-card-card-12-meta').props.children).toBe('Draft · version 4 · 1 lane, 2 steps, 0 decisions');
    expect(screen.getByTestId('flow-card-card-12-lanes-step-31')).toBeTruthy();
    expect(screen.getByText('New in this change')).toBeTruthy();
    expect(screen.getByTestId('flow-card-card-12-apply')).toBeTruthy();
    expect(screen.getByTestId('flow-card-card-12-dismiss')).toBeTruthy();
    expect(screen.queryByText('Coworker draft · not a decision')).toBeNull();
  });

  test('Apply reaches the server and the card redraws from its answer', async () => {
    mockPress.mockResolvedValue(cardFrom(change({ state: 'applied', applied_version: 5, decided_by: 'Rina', may: { ...may, undo: true, open: true } })));
    await draw(fence({ card: 12 }), { 'card,12': change() });
    await fireEvent.press(screen.getByTestId('flow-card-card-12-apply'));
    await waitFor(() => expect(screen.getByText('Done by Rina')).toBeTruthy());
    expect(mockPress).toHaveBeenCalledWith(account, 12, 'apply', false);
    expect(screen.getByTestId('flow-card-card-12-undo')).toBeTruthy();
    expect(screen.queryByTestId('flow-card-card-12-apply')).toBeNull();
  });

  test('a version conflict explains itself and applies to the latest version', async () => {
    const conflict = change({ problem: { code: 'conflict', since: 4, now: 5, conflicts: [] }, may: { ...may, rebase: true, dismiss: true, open: true } });
    mockPress.mockResolvedValue(cardFrom(change({ state: 'applied', decided_by: 'Rina', may })));
    await draw(fence({ card: 12 }), { 'card,12': conflict });
    expect(screen.getByText('Somebody changed this flow after the Coworker wrote this card, so nothing was applied. Version 4 then, version 5 now.')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('flow-card-card-12-rebase'));
    await waitFor(() => expect(mockPress).toHaveBeenCalledWith(account, 12, 'apply', true));
  });

  test('a server that cannot be reached changes nothing and offers to read again', async () => {
    mockPress.mockRejectedValue(new AppError('network'));
    mockRead.mockResolvedValue(cardFrom(change()));
    await draw(fence({ card: 12 }), { 'card,12': change() });
    await fireEvent.press(screen.getByTestId('flow-card-card-12-apply'));
    await waitFor(() => expect(screen.getByText('The server could not be reached, so nothing changed.')).toBeTruthy());
    expect(screen.getByTestId('flow-card-card-12-apply')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('flow-card-card-12-reload'));
    await waitFor(() => expect(screen.queryByTestId('flow-card-card-12-failed')).toBeNull());
    expect(mockRead).toHaveBeenCalledWith(account, 12);
  });

  test('a second tap before the first answer sends nothing more', async () => {
    let answer: (card: FlowCard | null) => void = () => undefined;
    mockPress.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    await draw(fence({ card: 12 }), { 'card,12': change() });
    const button = screen.getByTestId('flow-card-card-12-apply');
    await act(async () => {
      button.props.onClick();
      button.props.onClick();
    });
    expect(mockPress).toHaveBeenCalledTimes(1);
    answer(cardFrom(change({ state: 'applied', decided_by: 'Rina', may })));
    await waitFor(() => expect(screen.getByText('Done by Rina')).toBeTruthy());
  });

  test('a refused press shows why in place', async () => {
    mockPress.mockRejectedValue(new ApiError('not_allowed', 403));
    await draw(fence({ card: 12 }), { 'card,12': change() });
    await fireEvent.press(screen.getByTestId('flow-card-card-12-apply'));
    await waitFor(() => expect(screen.getByText('You cannot do this on this programme.')).toBeTruthy());
  });

  test('a card the reader may not see draws the could-not-be-read state and reads again', async () => {
    mockRead.mockResolvedValue(cardFrom(change()));
    await draw(fence({ card: 12 }), {});
    expect(screen.getByText('This flow card could not be read: it was removed, or it belongs to a programme you do not follow.')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('flow-card-card-12-retry'));
    await waitFor(() => expect(screen.getByTestId('flow-card-card-12-apply')).toBeTruthy());
  });

  test('Change sends the person\'s own words to the Coworker, not to the server', async () => {
    const onReply = jest.fn();
    await draw(fence({ card: 12 }), { 'card,12': change() }, { onReply });
    await fireEvent.press(screen.getByTestId('flow-card-card-12-change'));
    await fireEvent.changeText(screen.getByTestId('flow-card-card-12-ask'), 'The manager approves first');
    await fireEvent.press(screen.getByTestId('flow-card-card-12-send'));
    expect(onReply).toHaveBeenCalledWith('The manager approves first');
    expect(mockPress).not.toHaveBeenCalled();
  });

  test('a flow with no steps says what to tell the Coworker', async () => {
    const empty = change({ kind: 'create', flow: null, proposal: { code: 'AP-02', title: 'Refund', changes: [], preview: { status: 'draft', lanes: [], counts: { lanes: 0, steps: 0, decisions: 0, unexplained: 0 } } } });
    await draw(fence({ card: 12 }), { 'card,12': empty });
    expect(screen.getByTestId('flow-card-card-12-empty')).toBeTruthy();
    expect(screen.getByRole('header')).toHaveTextContent('New flow  AP-02 · Refund');
  });

  test('the lock card names who may lock it when the reader may not', async () => {
    const lock = change({ kind: 'lock', proposal: undefined, may: { ...may, dismiss: true }, lock: { approvers: [{ name: 'Budi', role: 'Finance Manager' }], you_may: false, you_unlock: false } });
    await draw(fence({ card: 12 }), { 'card,12': lock });
    expect(screen.getByText('Only Budi (Finance Manager) can lock it: on this card when they are on the team, or on the flow in the Kaitech app.')).toBeTruthy();
    expect(screen.queryByTestId('flow-card-card-12-lock')).toBeNull();
  });

  test('the export card shares the PDF downloaded from the card file route', async () => {
    mockDownload.mockResolvedValue({ uri: 'file:///cache/AP-01.pdf' });
    const exported = change({ kind: 'export', state: 'applied', proposal: undefined, may: { ...may, open: true }, export: { paper: 'A3', version: 4, file: { id: 88, name: 'AP-01-v4.pdf', size: 2048, pages: 2, url: '/web/content/88?download=true' } } });
    await draw(fence({ card: 12 }), { 'card,12': exported });
    expect(screen.getByText('A3, 2 pages')).toBeTruthy();
    await act(async () => {
      await fireEvent.press(screen.getByTestId('flow-card-card-12-share'));
    });
    expect(mockDownload).toHaveBeenCalledWith(expect.objectContaining({ accountId: 'acc-1', attachmentId: 88 }), 'https://erp.example.com/kaitech_mobile/flow/card/12/file', 'AP-01-v4.pdf', { Authorization: 'Bearer test' }, true);
    expect(mockShare).toHaveBeenCalledWith('file:///cache/AP-01.pdf', { mimeType: 'application/pdf', dialogTitle: 'AP-01-v4.pdf' });
  });

  test('the import card lists what it read and the flows it made', async () => {
    const imported = change({
      kind: 'import',
      state: 'applied',
      flow: null,
      proposal: undefined,
      decided_by: 'Rina',
      may,
      import: { sources: [{ id: 4, name: 'sop.pdf' }], pages: [], read: [{ name: 'sop.pdf', pages: [1, 2] }], warnings: ['Page 3 was blank'], flows: [{ id: 9, code: 'AP-03', title: 'Payment run', lanes: 2, steps: 5, decisions: 1, version: 1 }] },
    });
    await draw(fence({ card: 12 }), { 'card,12': imported });
    expect(screen.getByText('sop.pdf pages 1, 2')).toBeTruthy();
    expect(screen.getByText('AP-03 · Payment run')).toBeTruthy();
    expect(screen.getByText('2 lanes, 5 steps, 1 decision')).toBeTruthy();
    expect(screen.getByText('Page 3 was blank')).toBeTruthy();
  });

  test('Import on a waiting import card reaches the server', async () => {
    const waiting = change({ kind: 'import', flow: null, proposal: undefined, may: { ...may, apply: true, dismiss: true }, import: { sources: [{ id: 4, name: 'sop.pdf' }], pages: [], read: [], warnings: [], flows: [] } });
    mockPress.mockResolvedValue(cardFrom({ ...waiting, state: 'applied', decided_by: 'Rina', may }));
    await draw(fence({ card: 12 }), { 'card,12': waiting });
    expect(screen.getByText('From the first page, at most 8 pages per press')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('flow-card-card-12-import'));
    await waitFor(() => expect(screen.getByText('Done by Rina')).toBeTruthy());
    expect(mockPress).toHaveBeenCalledWith(account, 12, 'apply', false);
  });

  test('Open the flow goes to the phone flow screen', async () => {
    await draw(fence({ card: 12 }), { 'card,12': change() });
    await fireEvent.press(screen.getByTestId('flow-card-card-12-open'));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/program/[id]/flow/[flow]', params: { id: '3', flow: '7' } });
  });

  test('a flow block names an older version and reads it from the flow key', async () => {
    const older = { ...change({ id: 0, kind: 'flow', state: 'draft', summary: '', proposal: undefined, may: { ...may, open: true } }), shown_version: 3, versions: 5, preview: change().proposal.preview, problem: { code: 'newer_version', since: 3, now: 5 } };
    await draw(fence({ flow: 7, version: 3 }), { 'flow,7,3': older });
    expect(screen.getByText('This shows an earlier version; the flow has moved on. Version 3 then, version 5 now.')).toBeTruthy();
    expect(screen.getByTestId('flow-card-flow-7-3-meta').props.children).toBe('Draft · version 3 · 1 lane, 2 steps, 0 decisions');
    expect(screen.getByText('Here is the change.')).toBeTruthy();
  });
});
