import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { FlowApprovalScreen } from '../src/features/flow/FlowApprovalScreen';
import { awaitingFrom, type AwaitingFlow, type FlowDoc } from '../src/features/flow/model';

require('../src/i18n');

const mockDocument = jest.fn<Promise<FlowDoc>, []>();
const mockAwaiting = jest.fn<Promise<AwaitingFlow[]>, []>();
const mockLock = jest.fn();
const mockNotify = jest.fn();
const mockBack = jest.fn();
const mockReplace = jest.fn();

jest.mock('expo-sqlite/kv-store', () => ({ __esModule: true, default: { getItemSync: () => null, setItemSync: () => undefined, removeItemSync: () => undefined } }));
jest.mock('expo-network', () => require('./fixtures/network').expoNetwork);
jest.mock('../src/theme/reduceMotion', () => ({ useReduceMotion: () => true }));
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn(), replace: mockReplace, back: mockBack, canGoBack: () => true }),
  useLocalSearchParams: () => ({}),
  useFocusEffect: (effect: () => void) => {
    const { useEffect } = require('react');
    useEffect(effect, [effect]);
  },
}));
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
jest.mock('../src/ui/Sheet', () => {
  const { View } = jest.requireActual('react-native');
  return { Sheet: ({ children, footer, testID }: { children: unknown; footer?: unknown; testID?: string }) => <View testID={testID}>{children as never}{footer as never}</View> };
});
jest.mock('../src/auth/session', () => ({ useSession: () => ({ active: mockAccount }), onAccountForgotten: () => undefined, accountKnown: () => true }));
jest.mock('../src/ui/dialog', () => ({ notify: (text: string) => mockNotify(text) }));
jest.mock('../src/features/chat/chat', () => ({ onRealtimeNotifications: () => () => undefined, subscribeRealtimeChannel: () => () => undefined }));
jest.mock('../src/features/flow/api', () => ({
  document: () => mockDocument(),
  awaiting: () => mockAwaiting(),
  lock: (...args: unknown[]) => mockLock(...args),
}));

let mockAccount = { id: 'u_approver', origin: 'https://lab0.test', db: 'lab0', userId: 41, partnerId: 51, deviceId: 5, name: 'Akun Approver', login: 'approver@example.com', signedInAt: 0, access: { role: 'external', capabilities: ['client.home'] } };

const empty = { width: 0, height: 0, editable: false, lanes: [], boxes: {}, edges: [] };

function doc(status: 'explained' | 'locked', may: { lock: boolean }): FlowDoc {
  return {
    flow: {
      id: 99,
      code: 'TD-99',
      reference: '',
      title: 'Penerimaan barang',
      stream: 'Finance',
      status,
      version: status === 'locked' ? 152 : 151,
      updatedAt: 'now',
      locked: status === 'locked' ? { on: '2026-12-08', by: 'Ibu Sponsor', role: 'Program Sponsor' } : null,
      may: { edit: false, lock: may.lock, unlock: false, explain: false, export: true },
    },
    lanes: [{ id: 'L1', name: 'Gudang', role: 'Staff', unit: 'Logistik' }],
    steps: [{ id: 7, no: 1, text: 'Terima barang', kind: 'start', system: 'odoo', systemName: 'Odoo', menuPath: '', explanation: '', laneId: 'L1', links: [] }],
    layouts: { executive: empty, detail: empty, swimlane: empty },
  };
}

const waiting: AwaitingFlow = { id: 99, code: 'TD-99', title: 'Penerimaan barang', programmeId: 7, programme: 'PT Contoh', version: 151, signer: { name: 'Ibu Sponsor', role: 'Program Sponsor' } };

let run = 0;
beforeEach(() => {
  run += 1;
  mockAccount = { ...mockAccount, id: `u_approver${run}`, access: { role: 'external', capabilities: ['client.home'] } };
  [mockDocument, mockAwaiting, mockLock, mockNotify, mockBack, mockReplace].forEach((mock) => mock.mockReset());
});

async function openWaiting() {
  mockDocument.mockResolvedValue(doc('explained', { lock: true }));
  mockAwaiting.mockResolvedValue([waiting]);
  await render(<FlowApprovalScreen id={99} />);
  await waitFor(() => expect(screen.getByTestId('flow-approval-lock')).toBeTruthy());
  await fireEvent.press(screen.getByTestId('flow-approval-lock'));
  expect(screen.getByTestId('flow-approval-sheet')).toBeTruthy();
}

async function confirm() {
  await act(async () => {
    await fireEvent.press(screen.getByTestId('flow-approval-confirm'));
  });
}

describe('awaitingFrom', () => {
  it('reads the flows and the signer the server names, and drops rows without an id', () => {
    const flows = awaitingFrom({
      flows: [
        { id: 99, code: 'TD-99', title: 'Penerimaan barang', programme_id: 7, programme: 'PT Contoh', version: 151, status: 'explained', step_count: 4, updated_at: 'now', signer: { name: 'Ibu Sponsor', role: 'Program Sponsor' } },
        { code: 'no id' },
      ],
    });
    expect(flows).toEqual([waiting]);
  });

  it('reads an empty list as nothing waiting and refuses an answer that is not a list', () => {
    expect(awaitingFrom({ flows: [] })).toEqual([]);
    expect(() => awaitingFrom({ error_code: 'not_allowed' })).toThrow('flow_awaiting_invalid');
  });
});

describe('client approver flow screen', () => {
  it('shows the flow read-only, then locks it with the signer the server named', async () => {
    await openWaiting();
    expect(screen.getByTestId('flow-steps')).toHaveTextContent(/Terima barang/);
    expect(screen.queryByTestId('flow-edit')).toBeNull();
    expect(screen.queryByTestId('flow-unlock')).toBeNull();
    expect(screen.queryByTestId('flow-versions')).toBeNull();
    expect(screen.getByTestId('flow-approval-sheet')).toHaveTextContent(/Ibu Sponsor/);
    expect(screen.getByTestId('flow-approval-sheet')).toHaveTextContent(/Program Sponsor/);
    mockLock.mockResolvedValue({ kind: 'ok', doc: doc('locked', { lock: false }) });
    mockAwaiting.mockResolvedValue([]);
    await confirm();
    const [, id, base, signer] = mockLock.mock.calls[0];
    expect([id, base]).toEqual([99, 151]);
    expect(signer).toMatchObject({ name: 'Ibu Sponsor', role: 'Program Sponsor' });
    expect(signer.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    await waitFor(() => expect(screen.getByTestId('flow-approval-locked')).toHaveTextContent('Locked by Ibu Sponsor on 2026-12-08'));
    expect(screen.queryByTestId('flow-approval-lock')).toBeNull();
    expect(screen.queryByTestId('flow-approval-sheet')).toBeNull();
    expect(mockNotify).toHaveBeenCalledWith('The flow is locked in your name.');
    expect(mockAwaiting).toHaveBeenCalledTimes(2);
  });

  it('shows nothing of a flow that is not waiting for this account', async () => {
    mockDocument.mockResolvedValue(doc('explained', { lock: false }));
    mockAwaiting.mockResolvedValue([]);
    await render(<FlowApprovalScreen id={99} />);
    await waitFor(() => expect(screen.getByTestId('flow-approval-closed-empty')).toBeTruthy());
    expect(screen.getByText('This flow is not waiting for you')).toBeTruthy();
    expect(screen.queryByText('Terima barang')).toBeNull();
    expect(screen.queryByTestId('flow-canvas')).toBeNull();
    expect(screen.queryByTestId('flow-approval-lock')).toBeNull();
  });

  it('opens only a flow the awaiting list names, even when the document allows the lock', async () => {
    mockDocument.mockResolvedValue(doc('explained', { lock: true }));
    mockAwaiting.mockResolvedValue([{ ...waiting, id: 100 }]);
    await render(<FlowApprovalScreen id={99} />);
    await waitFor(() => expect(screen.getByTestId('flow-approval-closed-empty')).toBeTruthy());
    expect(screen.queryByTestId('flow-approval-lock')).toBeNull();
  });

  it('keeps the flow closed when the list names it but the server no longer allows the lock', async () => {
    mockDocument.mockResolvedValue(doc('explained', { lock: false }));
    mockAwaiting.mockResolvedValue([waiting]);
    await render(<FlowApprovalScreen id={99} />);
    await waitFor(() => expect(screen.getByTestId('flow-approval-closed-empty')).toBeTruthy());
    expect(screen.queryByTestId('flow-approval-lock')).toBeNull();
  });

  it('shows the server refusal instead of the flow', async () => {
    const { ApiError } = require('../src/api/odoo') as typeof import('../src/api/odoo');
    mockDocument.mockRejectedValue(new ApiError('not_allowed', 403));
    mockAwaiting.mockResolvedValue([]);
    await render(<FlowApprovalScreen id={99} />);
    await waitFor(() => expect(screen.getByTestId('flow-approval-error')).toBeTruthy());
    expect(screen.queryByTestId('flow-approval-lock')).toBeNull();
  });

  it('says the flow is already locked and reloads it', async () => {
    await openWaiting();
    mockLock.mockResolvedValue({ kind: 'locked' });
    mockDocument.mockResolvedValue(doc('locked', { lock: false }));
    mockAwaiting.mockResolvedValue([]);
    await confirm();
    expect(mockNotify).toHaveBeenCalledWith('This flow is already locked.');
    await waitFor(() => expect(screen.getByText('This flow is already locked')).toBeTruthy());
    expect(screen.queryByTestId('flow-approval-lock')).toBeNull();
  });

  it('says the permission is gone when the server no longer accepts the approver', async () => {
    await openWaiting();
    mockLock.mockResolvedValue({ kind: 'not_approver' });
    mockDocument.mockResolvedValue(doc('explained', { lock: false }));
    mockAwaiting.mockResolvedValue([]);
    await confirm();
    expect(mockNotify).toHaveBeenCalledWith('Only an approver can lock or unlock this flow.');
    await waitFor(() => expect(screen.getByTestId('flow-approval-closed-empty')).toBeTruthy());
  });

  it('reloads a flow that changed version and asks again with the new version', async () => {
    await openWaiting();
    mockLock.mockResolvedValueOnce({ kind: 'stale' });
    const newer = doc('explained', { lock: true });
    newer.flow.version = 153;
    mockDocument.mockResolvedValue(newer);
    await confirm();
    expect(mockNotify).toHaveBeenCalledWith('The flow changed while you were deciding. It was reloaded.');
    expect(screen.queryByTestId('flow-approval-sheet')).toBeNull();
    await waitFor(() => expect(mockDocument).toHaveBeenCalledTimes(2));
    mockLock.mockResolvedValue({ kind: 'ok', doc: doc('locked', { lock: false }) });
    await fireEvent.press(screen.getByTestId('flow-approval-lock'));
    await confirm();
    expect(mockLock.mock.calls[1][2]).toBe(153);
  });

  it('leaves the screen when the flow is gone for this account', async () => {
    await openWaiting();
    mockLock.mockResolvedValue({ kind: 'gone' });
    await confirm();
    expect(mockNotify).toHaveBeenCalledWith('This flow is no longer open to your account.');
    expect(mockBack).toHaveBeenCalled();
  });

  it('keeps the sheet open to try again when the network drops', async () => {
    await openWaiting();
    mockLock.mockRejectedValue(new TypeError('Network request failed'));
    await confirm();
    expect(mockNotify).toHaveBeenCalledWith('No network. Nothing was sent.');
    expect(screen.getByTestId('flow-approval-sheet')).toBeTruthy();
    expect(screen.getByTestId('flow-approval-lock')).toBeTruthy();
  });
});

describe('approver route guard', () => {
  const Route = (require('../src/app/flow-approval/[flow]') as typeof import('../src/app/flow-approval/[flow]')).default;

  it('opens for a client account and closes a link without a flow id', async () => {
    mockAwaiting.mockResolvedValue([]);
    await render(<Route />);
    expect(screen.queryByTestId('gate-client')).toBeNull();
    await waitFor(() => expect(screen.getByTestId('flow-approval-closed-empty')).toBeTruthy());
    expect(mockDocument).not.toHaveBeenCalled();
  });

  it('shows the team the client page gate and never loads the flow', async () => {
    mockAccount = { ...mockAccount, access: { role: 'internal', capabilities: ['team'] } };
    await render(<Route />);
    expect(screen.getByTestId('gate-client-title')).toHaveTextContent('This page is for client approvers.');
    expect(mockDocument).not.toHaveBeenCalled();
    expect(mockAwaiting).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByTestId('gate-client-leave'));
    expect(mockReplace).toHaveBeenCalledWith('/');
  });

  it('keeps an external account without a programme out', async () => {
    mockAccount = { ...mockAccount, access: { role: 'external', capabilities: [] } };
    await render(<Route />);
    expect(screen.getByTestId('gate-client')).toBeTruthy();
    expect(mockDocument).not.toHaveBeenCalled();
  });
});
