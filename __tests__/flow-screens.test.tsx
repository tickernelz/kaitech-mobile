import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { FlowListScreen } from '../src/features/flow/FlowListScreen';
import { FlowScreen } from '../src/features/flow/FlowScreen';
import type { FlowDoc, Streams } from '../src/features/flow/model';

require('../src/i18n');

const mockStreams = jest.fn<Promise<Streams>, []>();
const mockDocument = jest.fn<Promise<FlowDoc>, []>();
const mockCreate = jest.fn();
const mockImport = jest.fn();
const mockChoose = jest.fn();
const mockPickAttachments = jest.fn();
const mockBase64 = jest.fn();
const mockPush = jest.fn();
const mockLock = jest.fn();
const mockUnlock = jest.fn();
const mockVersions = jest.fn();
const mockNotify = jest.fn();
const mockPrompt = jest.fn<Promise<string | null>, []>();
const mockDrop = jest.fn();
let mockUuids = 0;

jest.mock('expo-sqlite/kv-store', () => ({ __esModule: true, default: { getItemSync: () => null, setItemSync: () => undefined, removeItemSync: () => undefined } }));
jest.mock('expo-network', () => require('./fixtures/network').expoNetwork);
jest.mock('expo-crypto', () => ({ randomUUID: () => (mockUuids += 1) === 1 ? '11111111-1111-4111-8111-111111111111' : `key-${mockUuids}` }));
jest.mock('../src/theme/reduceMotion', () => ({ useReduceMotion: () => true }));
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, replace: jest.fn(), back: jest.fn() }),
  useLocalSearchParams: () => ({ id: '7' }),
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
jest.mock('react-native/Libraries/Components/RefreshControl/RefreshControl', () => {
  const { View } = jest.requireActual('react-native');
  const Control = (props: object) => <View {...props} />;
  return { __esModule: true, default: Control };
});
jest.mock('../src/auth/session', () => ({ useSession: () => ({ active: mockAccount }), onAccountForgotten: () => undefined, accountKnown: () => true }));
jest.mock('../src/ui/dialog', () => ({ notify: (text: string) => mockNotify(text), prompt: () => mockPrompt(), confirm: jest.fn(), choose: () => mockChoose() }));
jest.mock('../src/features/chat/ui/attach', () => ({ pickAttachments: () => mockPickAttachments() }));
jest.mock('../src/features/chat/files', () => ({ localFile: () => ({ base64: () => mockBase64() }), dropFile: (uri: string) => mockDrop(uri) }));
jest.mock('../src/features/chat/chat', () => ({ onRealtimeNotifications: () => () => undefined, subscribeRealtimeChannel: () => () => undefined }));
jest.mock('../src/features/flow/api', () => ({
  streams: () => mockStreams(),
  document: () => mockDocument(),
  create: (...args: unknown[]) => mockCreate(...args),
  exportPath: (id: number) => `/kaitech_mobile/flow/${id}/export.pdf`,
  exportName: () => 'TD-01-v4.pdf',
  save: jest.fn(),
  lock: (...args: unknown[]) => mockLock(...args),
  unlock: (...args: unknown[]) => mockUnlock(...args),
  versions: () => mockVersions(),
  version: jest.fn(),
  importFrom: (...args: unknown[]) => mockImport(...args),
}));

let mockAccount = { id: 'u_flow', origin: 'https://lab0.test', db: 'lab0', userId: 2, partnerId: 3, deviceId: 5, name: 'Admin', login: 'admin@example.com', signedInAt: 0, access: { role: 'admin', capabilities: ['team'] } };

function streams(): Streams {
  return {
    may: { create: true, edit: true, lock: true },
    streams: [
      { id: 'programme:7', name: 'Finance', programmeId: 7, flows: [{ id: 12, code: 'TD-01', title: 'Penerimaan barang', status: 'locked', version: 4, stepCount: 11, lockedBy: 'Mas Khusnul', lockedOn: '2026-12-03', updatedAt: 'now' }] },
      { id: 'programme:8', name: 'Logistik', programmeId: 8, flows: [] },
    ],
  };
}

function doc(status: 'draft' | 'locked' = 'locked'): FlowDoc {
  return {
    flow: { id: 12, code: 'TD-01', reference: 'BPM-FIN-PBH-02', title: 'Penerimaan barang', stream: 'Finance', status, version: 4, updatedAt: 'now', locked: status === 'locked' ? { on: '2026-12-03', by: 'Mas Khusnul', role: 'Manager' } : null, may: { edit: status !== 'locked', lock: status !== 'locked', unlock: status === 'locked', explain: true, export: true } },
    lanes: [{ id: 'L1', name: 'Gudang', role: 'Staff', unit: 'Logistik' }],
    steps: [
      { id: 7, no: 1, text: 'Terima barang', kind: 'start', system: 'odoo', systemName: 'Odoo', menuPath: 'Inventory > Receipts', explanation: 'Barang dicatat di Odoo', laneId: 'L1', links: [] },
      { id: 8, no: 2, text: 'Catat ke buku', kind: 'step', system: null, systemName: '', menuPath: '', explanation: '', laneId: 'L1', links: [] },
    ],
    layouts: { executive: { width: 0, height: 0, editable: false, lanes: [], boxes: {}, edges: [] }, detail: { width: 0, height: 0, editable: false, lanes: [], boxes: {}, edges: [] }, swimlane: { width: 0, height: 0, editable: false, lanes: [], boxes: {}, edges: [] } },
  };
}

let run = 0;
beforeEach(() => {
  run += 1;
  mockAccount = { ...mockAccount, id: `u_flow${run}` };
  mockUuids = 0;
  [mockStreams, mockDocument, mockCreate, mockImport, mockChoose, mockPickAttachments, mockBase64, mockPush, mockLock, mockUnlock, mockVersions, mockNotify, mockPrompt, mockDrop].forEach((mock) => mock.mockReset());
});

describe('flow list', () => {
  it('lists flows only for the chosen programme with status and step count', async () => {
    mockStreams.mockResolvedValue(streams());
    await render(<FlowListScreen programme={7} />);
    await waitFor(() => expect(screen.getByTestId('flow-row-12')).toBeTruthy());
    expect(screen.getByText('TD-01 · Penerimaan barang')).toBeTruthy();
    expect(screen.getAllByText(/Locked/).length).toBeGreaterThan(0);
    expect(screen.queryByTestId('flow-row-13')).toBeNull();
  });

  it('names the approver only while the flow is locked', async () => {
    const data = streams();
    data.streams[0].flows.push({ id: 13, code: 'TD-02', title: 'Retur', status: 'explained', version: 6, stepCount: 3, lockedBy: 'Irfan Uji', lockedOn: null, updatedAt: 'now' });
    mockStreams.mockResolvedValue(data);
    await render(<FlowListScreen programme={7} />);
    await waitFor(() => expect(screen.getByTestId('flow-row-13')).toBeTruthy());
    expect(screen.getByText(/Locked by Mas Khusnul on 2026-12-03/)).toBeTruthy();
    expect(screen.queryByText(/Irfan Uji/)).toBeNull();
  });

  it('lists every programme on the all-flows entry and opens each flow under its own programme', async () => {
    const data = streams();
    data.streams[1].flows.push({ id: 21, code: 'LG-01', title: 'Kirim barang', status: 'draft', version: 1, stepCount: 2, lockedBy: null, lockedOn: null, updatedAt: 'now' });
    mockStreams.mockResolvedValue(data);
    await render(<FlowListScreen programme={null} />);
    await waitFor(() => expect(screen.getByTestId('flow-row-21')).toBeTruthy());
    expect(screen.getByText('Finance')).toBeTruthy();
    expect(screen.getByText('Logistik')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('flow-row-21'));
    expect(mockPush).toHaveBeenLastCalledWith({ pathname: '/program/[id]/flow/[flow]', params: { id: '8', flow: '21' } });
    await fireEvent.press(screen.getByTestId('flow-row-12'));
    expect(mockPush).toHaveBeenLastCalledWith({ pathname: '/program/[id]/flow/[flow]', params: { id: '7', flow: '12' } });
    expect(screen.queryByTestId('flow-new')).toBeNull();
  });

  it('shows the empty state when the programme has no flow', async () => {
    mockStreams.mockResolvedValue(streams());
    await render(<FlowListScreen programme={9} />);
    await waitFor(() => expect(screen.getByTestId('flow-list-empty')).toBeTruthy());

    mockStreams.mockResolvedValue({ may: { create: false, edit: false, lock: false }, streams: [] });
    await render(<FlowListScreen programme={null} />);
    await waitFor(() => expect(screen.getAllByTestId('flow-list-empty').length).toBeGreaterThan(0));
  });

  it('offers no new-flow action without may.create', async () => {
    mockStreams.mockResolvedValue({ may: { create: false, edit: false, lock: false }, streams: streams().streams });
    await render(<FlowListScreen programme={7} />);
    await waitFor(() => expect(screen.getByTestId('flow-row-12')).toBeTruthy());
    await waitFor(() => expect(screen.queryByTestId('flow-new')).toBeNull());
  });

  it('imports a picked PDF as base64 documents with one idempotency key', async () => {
    mockStreams.mockResolvedValue(streams());
    mockChoose.mockResolvedValue('files');
    mockPickAttachments.mockResolvedValue([{ uri: 'file://flow.pdf', name: 'flow.pdf', mimetype: 'application/pdf', size: 2048, voice: false, durationMs: null }]);
    mockBase64.mockReturnValue('REVG');
    mockImport.mockResolvedValue({ flows: [{ id: 31, code: 'TD-17', title: 'Baru' }], warnings: [] });
    await render(<FlowListScreen programme={7} />);
    await waitFor(() => expect(screen.getByTestId('flow-import')).toBeTruthy());
    await fireEvent.press(screen.getByTestId('flow-import'));
    await waitFor(() => expect(mockImport).toHaveBeenCalled());
    const [account, programme, documents, key] = mockImport.mock.calls[0];
    expect(programme).toBe(7);
    expect(documents).toEqual([{ name: 'flow.pdf', mimetype: 'application/pdf', data: 'REVG' }]);
    expect(key).toBe('11111111-1111-4111-8111-111111111111');
    expect(account).toBe(mockAccount);
    await waitFor(() => expect(mockPush).toHaveBeenCalledWith(expect.objectContaining({ params: { id: '7', flow: '31' } })));
  });

  it('sends only the files that fit the 25 MB total and names the ones left out', async () => {
    const mb = 1024 * 1024;
    mockStreams.mockResolvedValue(streams());
    mockChoose.mockResolvedValue('files');
    mockPickAttachments.mockResolvedValue([
      { uri: 'file://a.pdf', name: 'a.pdf', mimetype: 'application/pdf', size: 20 * mb, voice: false, durationMs: null },
      { uri: 'file://b.pdf', name: 'b.pdf', mimetype: 'application/pdf', size: 10 * mb, voice: false, durationMs: null },
    ]);
    mockBase64.mockReturnValue('REVG');
    mockImport.mockResolvedValue({ flows: [{ id: 31, code: 'TD-01', title: 'A' }], warnings: [] });
    await render(<FlowListScreen programme={7} />);
    await waitFor(() => expect(screen.getByTestId('flow-import')).toBeTruthy());
    await fireEvent.press(screen.getByTestId('flow-import'));
    await waitFor(() => expect(mockImport).toHaveBeenCalled());
    expect((mockImport.mock.calls[0] as unknown[])[2]).toEqual([{ name: 'a.pdf', mimetype: 'application/pdf', data: 'REVG' }]);
    expect(mockNotify).toHaveBeenCalledWith('One import holds 25 MB in total, so these files were left out: b.pdf');
    await waitFor(() => expect(mockDrop.mock.calls.map((call) => call[0])).toEqual(['file://a.pdf', 'file://b.pdf']));
  });

  it('removes the staged copy when a file is refused before upload', async () => {
    mockStreams.mockResolvedValue(streams());
    mockChoose.mockResolvedValue('files');
    mockPickAttachments.mockResolvedValue([{ uri: 'file://notes.txt', name: 'notes.txt', mimetype: 'text/plain', size: 10, voice: false, durationMs: null }]);
    await render(<FlowListScreen programme={7} />);
    await waitFor(() => expect(screen.getByTestId('flow-import')).toBeTruthy());
    await fireEvent.press(screen.getByTestId('flow-import'));
    await waitFor(() => expect(mockDrop).toHaveBeenCalledWith('file://notes.txt'));
    expect(mockImport).not.toHaveBeenCalled();
  });

  it('retries the same pick with the same idempotency key after a timeout', async () => {
    const { AppError } = jest.requireActual('../src/auth/errors');
    mockStreams.mockResolvedValue(streams());
    mockChoose.mockResolvedValue('files');
    const pick = () => [{ uri: `file://${Math.random()}/flow.pdf`, name: 'flow.pdf', mimetype: 'application/pdf', size: 2048, voice: false, durationMs: null }];
    mockPickAttachments.mockImplementation(() => Promise.resolve(pick()));
    mockBase64.mockReturnValue('REVG');
    mockImport.mockRejectedValueOnce(new AppError('network'));
    mockImport.mockResolvedValueOnce({ flows: [{ id: 31, code: 'TD-01', title: 'A' }], warnings: [] });
    await render(<FlowListScreen programme={7} />);
    await waitFor(() => expect(screen.getByTestId('flow-import')).toBeTruthy());
    await fireEvent.press(screen.getByTestId('flow-import'));
    await waitFor(() => expect(mockImport).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(mockNotify).toHaveBeenCalled());
    await fireEvent.press(screen.getByTestId('flow-import'));
    await waitFor(() => expect(mockImport).toHaveBeenCalledTimes(2));
    expect((mockImport.mock.calls[1] as unknown[])[3]).toBe((mockImport.mock.calls[0] as unknown[])[3]);
  });

  it('refuses an unsupported file before it reaches the server', async () => {
    mockStreams.mockResolvedValue(streams());
    mockChoose.mockResolvedValue('files');
    mockPickAttachments.mockResolvedValue([{ uri: 'file://notes.txt', name: 'notes.txt', mimetype: 'text/plain', size: 10, voice: false, durationMs: null }]);
    await render(<FlowListScreen programme={7} />);
    await waitFor(() => expect(screen.getByTestId('flow-import')).toBeTruthy());
    await fireEvent.press(screen.getByTestId('flow-import'));
    await waitFor(() => expect(mockNotify).toHaveBeenCalledWith('Only PDF, PNG, JPEG and WebP files are read.'));
    expect(mockImport).not.toHaveBeenCalled();
  });

  it('shows the server page warning after an import', async () => {
    mockStreams.mockResolvedValue(streams());
    mockChoose.mockResolvedValue('files');
    mockPickAttachments.mockResolvedValue([{ uri: 'file://big.pdf', name: 'big.pdf', mimetype: 'application/pdf', size: 2048, voice: false, durationMs: null }]);
    mockBase64.mockReturnValue('REVG');
    mockImport.mockResolvedValue({ flows: [{ id: 31, code: 'TD-01', title: 'A' }], warnings: ['big.pdf: read pages 1-8 and left 9-17 for the next request.'] });
    await render(<FlowListScreen programme={7} />);
    await waitFor(() => expect(screen.getByTestId('flow-import')).toBeTruthy());
    await fireEvent.press(screen.getByTestId('flow-import'));
    await waitFor(() => expect(mockNotify).toHaveBeenCalledWith('big.pdf: read pages 1-8 and left 9-17 for the next request.'));
  });

  it('surfaces a failed load with retry', async () => {
    mockStreams.mockRejectedValue(new Error('boom'));
    await render(<FlowListScreen programme={7} />);
    await waitFor(() => expect(screen.getByTestId('flow-list-error')).toBeTruthy());
  });
});

describe('flow reader', () => {
  it('marks a locked flow and shows the signer', async () => {
    mockDocument.mockResolvedValue(doc('locked'));
    await render(<FlowScreen id={12} />);
    await waitFor(() => expect(screen.getByTestId('flow-locked')).toBeTruthy());
    expect(screen.getByText(/Mas Khusnul/)).toBeTruthy();
  });

  it('refuses a lock from someone the server does not accept as approver', async () => {
    mockDocument.mockResolvedValue(doc('draft'));
    mockLock.mockResolvedValue({ kind: 'not_approver' });
    await render(<FlowScreen id={12} />);
    await waitFor(() => expect(screen.getByTestId('flow-lock')).toBeTruthy());
    await fireEvent.press(screen.getByTestId('flow-lock'));
    await waitFor(() => expect(screen.getByTestId('flow-signer-name')).toBeTruthy());
    await fireEvent.changeText(screen.getByTestId('flow-signer-name'), 'Rina');
    await waitFor(async () => {
      await fireEvent.press(screen.getByTestId('flow-lock-confirm'));
      expect(mockLock).toHaveBeenCalled();
    });
    expect(mockLock.mock.calls[0][3]).toMatchObject({ name: 'Rina' });
    await waitFor(() => expect(mockNotify).toHaveBeenCalledWith('Only an approver can lock or unlock this flow.'));
    expect(screen.getByTestId('flow-lock-sheet')).toBeTruthy();
  });

  it('locks with the signer and swaps the flow for the locked answer', async () => {
    mockDocument.mockResolvedValue(doc('draft'));
    mockLock.mockResolvedValue({ kind: 'ok', doc: doc('locked') });
    await render(<FlowScreen id={12} />);
    await waitFor(() => expect(screen.getByTestId('flow-lock')).toBeTruthy());
    await fireEvent.press(screen.getByTestId('flow-lock'));
    await waitFor(() => expect(screen.getByTestId('flow-signer-name')).toBeTruthy());
    await fireEvent.changeText(screen.getByTestId('flow-signer-name'), 'Mas Khusnul');
    await waitFor(async () => {
      await fireEvent.press(screen.getByTestId('flow-lock-confirm'));
      expect(mockLock).toHaveBeenCalled();
    });
    await waitFor(() => expect(screen.getByTestId('flow-locked')).toBeTruthy());
    expect(screen.queryByTestId('flow-lock-sheet')).toBeNull();
  });

  it('asks KaiBot of the programme with a draft that names the open flow', async () => {
    mockDocument.mockResolvedValue(doc('draft'));
    await render(<FlowScreen id={12} />);
    await waitFor(() => expect(screen.getByTestId('flow-ask')).toBeTruthy());
    await fireEvent.press(screen.getByTestId('flow-ask'));
    expect(mockPush).toHaveBeenLastCalledWith({ pathname: '/program/[id]/coworker', params: { id: '7', prefill: 'About flow "TD-01 · Penerimaan barang" (id 12): ' } });
  });

  it('lists the earlier versions with state and author', async () => {
    mockDocument.mockResolvedValue(doc('draft'));
    mockVersions.mockResolvedValue([
      { version: 4, state: 'draft', at: '2026-12-03 09:00', by: 'Irfan', summary: 'Ubah langkah 3' },
      { version: 3, state: 'locked', at: '2026-12-02 15:00', by: 'Mas Khusnul', summary: 'Kunci' },
    ]);
    await render(<FlowScreen id={12} />);
    await waitFor(() => expect(screen.getByTestId('flow-versions')).toBeTruthy());
    await fireEvent.press(screen.getByTestId('flow-versions'));
    await waitFor(() => expect(screen.getByTestId('flow-version-4')).toBeTruthy());
    expect(screen.getByText(/Version 3/)).toBeTruthy();
  });

  it('switches to the step list and opens the explanation sheet', async () => {
    mockDocument.mockResolvedValue(doc('draft'));
    await render(<FlowScreen id={12} />);
    await waitFor(() => expect(screen.getByTestId('flow-mode-list')).toBeTruthy());
    await fireEvent.press(screen.getByTestId('flow-mode-list'));
    await waitFor(() => expect(screen.getByTestId('flow-step-7')).toBeTruthy());
    await fireEvent.press(screen.getByTestId('flow-step-7'));
    await waitFor(() => expect(screen.getByTestId('flow-step-sheet')).toBeTruthy());
    expect(screen.getByText('Barang dicatat di Odoo')).toBeTruthy();
    expect(screen.getByText('Inventory / Receipts')).toBeTruthy();
  });
});
