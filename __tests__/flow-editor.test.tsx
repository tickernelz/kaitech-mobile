import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { FlowEditorScreen } from '../src/features/flow/FlowEditorScreen';
import type { FlowDoc } from '../src/features/flow/model';
import type { Op } from '../src/features/flow/ops';

require('../src/i18n');

const mockDocument = jest.fn<Promise<FlowDoc>, []>();
const mockSave = jest.fn();
const mockNotify = jest.fn();
const mockChoose = jest.fn();
const mockPrompt = jest.fn();
const mockPush = jest.fn();
let mockRealtime: ((notification: { type: string; payload: unknown }) => void) | null = null;

jest.mock('expo-sqlite/kv-store', () => ({ __esModule: true, default: { getItemSync: () => null, setItemSync: () => undefined, removeItemSync: () => undefined } }));
jest.mock('expo-network', () => require('./fixtures/network').expoNetwork);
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
  return { GestureDetector: ({ children }: { children: unknown }) => <View>{children as never}</View>, usePanGesture: gesture, usePinchGesture: gesture, useTapGesture: gesture, useSimultaneousGestures: gesture, useExclusiveGestures: gesture };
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
jest.mock('../src/ui/dialog', () => ({ notify: (text: string) => mockNotify(text), confirm: () => Promise.resolve(true), prompt: () => mockPrompt(), choose: () => mockChoose() }));
jest.mock('../src/features/chat/chat', () => ({
  onRealtimeNotifications: (listener: (notification: { type: string; payload: unknown }) => void) => {
    mockRealtime = listener;
    return () => undefined;
  },
  subscribeRealtimeChannel: () => () => undefined,
}));
jest.mock('../src/features/flow/api', () => ({
  document: () => mockDocument(),
  save: (...args: unknown[]) => mockSave(...args),
  streams: () => Promise.resolve({ may: { create: true, edit: true, lock: true }, streams: [] }),
  create: jest.fn(),
  lock: jest.fn(),
  unlock: jest.fn(),
  versions: jest.fn(),
  version: jest.fn(),
  importFrom: jest.fn(),
  exportPath: jest.fn(),
  exportName: jest.fn(),
}));

let mockAccount = { id: 'u_edit', origin: 'https://lab0.test', db: 'lab0', userId: 2, partnerId: 3, deviceId: 5, name: 'Admin', login: 'admin@example.com', signedInAt: 0, access: { role: 'admin', capabilities: ['team'] } };

function doc(version = 3, status: 'draft' | 'locked' = 'draft'): FlowDoc {
  return {
    flow: { id: 12, code: 'TD-01', reference: '', title: 'A', stream: 'Finance', status, version, updatedAt: 'now', locked: null, may: { edit: status !== 'locked', lock: true, unlock: false, explain: true, export: true } },
    lanes: [{ id: 'L1', name: 'Gudang', role: 'Staff', unit: 'Logistik' }, { id: 'L2', name: 'Finance', role: 'Manager', unit: 'Keuangan' }],
    steps: [{ id: 7, no: 1, text: 'Terima', kind: 'step', system: 'odoo', systemName: 'Odoo', menuPath: '', explanation: '', laneId: 'L1', links: [] }],
    layouts: { executive: { width: 0, height: 0, editable: false, lanes: [], boxes: {}, edges: [] }, detail: { width: 0, height: 0, editable: false, lanes: [], boxes: {}, edges: [] }, swimlane: { width: 0, height: 0, editable: false, lanes: [], boxes: {}, edges: [] } },
  };
}

function ok(next: FlowDoc, applied: { index: number; stepId: number | null; linkId: number | null; laneId?: string | null }[] = []) {
  return { kind: 'ok', answer: { version: next.flow.version, doc: next, conflicts: [], applied } };
}

let run = 0;
beforeEach(() => {
  run += 1;
  mockAccount = { ...mockAccount, id: `u_edit${run}` };
  [mockDocument, mockSave, mockNotify, mockChoose, mockPrompt, mockPush].forEach((mock) => mock.mockReset());
  mockRealtime = null;
});

describe('flow editor', () => {
  it('asks KaiBot of the programme about the open flow and shows the change its card applied', async () => {
    mockDocument.mockResolvedValueOnce(doc());
    await render(<FlowEditorScreen id={12} />);
    await waitFor(() => expect(screen.getByTestId('flow-editor-ask')).toBeTruthy());
    await fireEvent.press(screen.getByTestId('flow-editor-ask'));
    expect(mockPush).toHaveBeenLastCalledWith({ pathname: '/program/[id]/coworker', params: { id: '7', prefill: 'About flow "TD-01 · A" (id 12): ' } });
    const applied = doc(4);
    applied.steps.push({ id: 31, no: 2, text: 'Cek faktur', kind: 'step', system: 'odoo', systemName: 'Odoo', menuPath: '', explanation: '', laneId: 'L1', links: [] });
    mockDocument.mockResolvedValueOnce(applied);
    await act(async () => mockRealtime?.({ type: 'flow.changed', payload: { flow_id: 12, version: 4 } }));
    await fireEvent.press(screen.getByTestId('flow-editor-mode-list'));
    await waitFor(() => expect(screen.getByTestId('flow-edit-step-31')).toBeTruthy());
  });

  it('adds a step through one create op and keeps it selected', async () => {
    mockDocument.mockResolvedValue(doc());
    const next = doc(4);
    next.steps.push({ id: 99, no: null, text: '', kind: 'step', system: 'odoo', systemName: '', menuPath: '', explanation: '', laneId: 'L1', links: [] });
    mockSave.mockResolvedValue(ok(next, [{ index: 0, stepId: 99, linkId: null }]));
    await render(<FlowEditorScreen id={12} />);
    await waitFor(() => expect(screen.getByTestId('flow-add-first')).toBeTruthy());
    await fireEvent.press(screen.getByTestId('flow-add-first'));
    await waitFor(() => expect(mockSave).toHaveBeenCalled());
    const [account, id, base, ops] = mockSave.mock.calls[0] as [unknown, number, number, Op[]];
    expect(id).toBe(12);
    expect(base).toBe(3);
    expect(ops).toHaveLength(1);
    expect(ops[0]).toMatchObject({ op: 'step.create', after_step: 7, lane_id: 'L1' });
    await waitFor(() => expect(screen.getByTestId('flow-edit-sheet')).toBeTruthy());
  });

  it('sends the inverse op on undo', async () => {
    mockDocument.mockResolvedValue(doc());
    const next = doc(4);
    next.steps.push({ id: 99, no: null, text: '', kind: 'step', system: 'odoo', systemName: '', menuPath: '', explanation: '', laneId: 'L1', links: [] });
    mockSave.mockResolvedValueOnce(ok(next, [{ index: 0, stepId: 99, linkId: null }]));
    await render(<FlowEditorScreen id={12} />);
    await waitFor(() => expect(screen.getByTestId('flow-add-first')).toBeTruthy());
    await fireEvent.press(screen.getByTestId('flow-add-first'));
    await waitFor(() => expect(screen.getByTestId('flow-undo')).toBeTruthy());
    mockSave.mockResolvedValueOnce(ok(doc(5)));
    await fireEvent.press(screen.getByTestId('flow-undo'));
    await waitFor(() => expect(mockSave).toHaveBeenCalledTimes(2));
    const [, , base, ops] = mockSave.mock.calls[1] as [unknown, number, number, Op[]];
    expect(base).toBe(4);
    expect(ops).toEqual([{ op: 'step.delete', step_id: 99 }]);
  });

  it('redoes an undone add by reviving the same step and keeps the next undo valid', async () => {
    mockDocument.mockResolvedValue(doc());
    const added = doc(4);
    added.steps.push({ id: 99, no: null, text: '', kind: 'step', system: 'odoo', systemName: '', menuPath: '', explanation: '', laneId: 'L1', links: [] });
    mockSave.mockResolvedValueOnce(ok(added, [{ index: 0, stepId: 99, linkId: null }]));
    await render(<FlowEditorScreen id={12} />);
    await waitFor(() => expect(screen.getByTestId('flow-add-first')).toBeTruthy());
    await fireEvent.press(screen.getByTestId('flow-add-first'));
    await waitFor(() => expect(mockSave).toHaveBeenCalledTimes(1));
    mockSave.mockResolvedValueOnce(ok(doc(5)));
    await fireEvent.press(screen.getByTestId('flow-undo'));
    await waitFor(() => expect(mockSave).toHaveBeenCalledTimes(2));
    const revived = doc(6);
    revived.steps.push({ ...added.steps[1] });
    mockSave.mockResolvedValueOnce(ok(revived, [{ index: 0, stepId: 99, linkId: null }]));
    await waitFor(() => expect(screen.getByTestId('flow-redo').props.accessibilityState?.disabled).not.toBe(true));
    await fireEvent.press(screen.getByTestId('flow-redo'));
    await waitFor(() => expect(mockSave).toHaveBeenCalledTimes(3));
    const [, , redoBase, redoOps] = mockSave.mock.calls[2] as [unknown, number, number, Op[]];
    expect(redoBase).toBe(5);
    expect(redoOps).toHaveLength(1);
    expect(redoOps[0]).toMatchObject({ op: 'step.create', after_step: 7, lane_id: 'L1', step_id: 99 });
    mockSave.mockResolvedValueOnce(ok(doc(7)));
    await waitFor(() => expect(screen.getByTestId('flow-undo').props.accessibilityState?.disabled).not.toBe(true));
    await fireEvent.press(screen.getByTestId('flow-undo'));
    await waitFor(() => expect(mockSave).toHaveBeenCalledTimes(4));
    expect((mockSave.mock.calls[3] as [unknown, number, number, Op[]])[3]).toEqual([{ op: 'step.delete', step_id: 99 }]);
  });

  it('redoes an undone text edit with the new text, and undo after it restores the old one', async () => {
    mockDocument.mockResolvedValue(doc());
    const edited = doc(4);
    edited.steps[0] = { ...edited.steps[0], text: 'Terima barang' };
    mockSave.mockResolvedValueOnce(ok(edited));
    await render(<FlowEditorScreen id={12} />);
    await waitFor(() => expect(screen.getByTestId('flow-editor-mode-list')).toBeTruthy());
    await fireEvent.press(screen.getByTestId('flow-editor-mode-list'));
    await waitFor(() => expect(screen.getByTestId('flow-edit-step-7')).toBeTruthy());
    await fireEvent.press(screen.getByTestId('flow-edit-step-7'));
    await waitFor(() => expect(screen.getByTestId('flow-field-text')).toBeTruthy());
    await fireEvent.changeText(screen.getByTestId('flow-field-text'), 'Terima barang');
    await fireEvent(screen.getByTestId('flow-field-text'), 'endEditing');
    await waitFor(() => expect(mockSave).toHaveBeenCalledTimes(1));
    expect((mockSave.mock.calls[0] as [unknown, number, number, Op[]])[3]).toEqual([{ op: 'step.update', step_id: 7, patch: { text: 'Terima barang' } }]);
    mockSave.mockResolvedValueOnce(ok(doc(5)));
    await fireEvent.press(screen.getByTestId('flow-undo'));
    await waitFor(() => expect(mockSave).toHaveBeenCalledTimes(2));
    expect((mockSave.mock.calls[1] as [unknown, number, number, Op[]])[3]).toEqual([{ op: 'step.update', step_id: 7, patch: { text: 'Terima' } }]);
    const redone = doc(6);
    redone.steps[0] = { ...redone.steps[0], text: 'Terima barang' };
    mockSave.mockResolvedValueOnce(ok(redone));
    await waitFor(() => expect(screen.getByTestId('flow-redo').props.accessibilityState?.disabled).not.toBe(true));
    await fireEvent.press(screen.getByTestId('flow-redo'));
    await waitFor(() => expect(mockSave).toHaveBeenCalledTimes(3));
    expect((mockSave.mock.calls[2] as [unknown, number, number, Op[]])[3]).toEqual([{ op: 'step.update', step_id: 7, patch: { text: 'Terima barang' } }]);
    mockSave.mockResolvedValueOnce(ok(doc(7)));
    await waitFor(() => expect(screen.getByTestId('flow-undo').props.accessibilityState?.disabled).not.toBe(true));
    await fireEvent.press(screen.getByTestId('flow-undo'));
    await waitFor(() => expect(mockSave).toHaveBeenCalledTimes(4));
    expect((mockSave.mock.calls[3] as [unknown, number, number, Op[]])[3]).toEqual([{ op: 'step.update', step_id: 7, patch: { text: 'Terima' } }]);
  });

  it('undoes a recreated link by the id the server gave it', async () => {
    const linked = (version: number, linkId: number | null) => {
      const next = doc(version);
      next.steps.push({ id: 8, no: 2, text: 'Catat', kind: 'step', system: 'odoo', systemName: 'Odoo', menuPath: '', explanation: '', laneId: 'L1', links: [] });
      if (linkId !== null) next.steps[0] = { ...next.steps[0], links: [{ id: linkId, toStep: 8, toFlow: null, label: 'Ya', kind: 'yes' }] };
      return next;
    };
    mockDocument.mockResolvedValue(linked(3, null));
    mockChoose.mockResolvedValue('ya');
    await render(<FlowEditorScreen id={12} />);
    await waitFor(() => expect(screen.getByTestId('flow-editor-mode-list')).toBeTruthy());
    await fireEvent.press(screen.getByTestId('flow-editor-mode-list'));
    await waitFor(() => expect(screen.getByTestId('flow-edit-step-7')).toBeTruthy());
    await fireEvent.press(screen.getByTestId('flow-edit-step-7'));
    await waitFor(() => expect(screen.getByTestId('flow-add-link')).toBeTruthy());
    mockSave.mockResolvedValueOnce(ok(linked(4, 50), [{ index: 0, stepId: null, linkId: 50 }]));
    await fireEvent.press(screen.getByTestId('flow-add-link'));
    await waitFor(() => expect(screen.getByTestId('flow-link-target-8')).toBeTruthy());
    await fireEvent.press(screen.getByTestId('flow-link-target-8'));
    await waitFor(() => expect(screen.getByTestId('flow-unlink-50')).toBeTruthy());
    mockSave.mockResolvedValueOnce(ok(linked(5, null)));
    await fireEvent.press(screen.getByTestId('flow-unlink-50'));
    await waitFor(() => expect(mockSave).toHaveBeenCalledTimes(2));
    expect((mockSave.mock.calls[1] as [unknown, number, number, Op[]])[3]).toEqual([{ op: 'link.delete', link_id: 50 }]);
    mockSave.mockResolvedValueOnce(ok(linked(6, 51), [{ index: 0, stepId: null, linkId: 51 }]));
    await waitFor(() => expect(screen.getByTestId('flow-undo').props.accessibilityState?.disabled).not.toBe(true));
    await fireEvent.press(screen.getByTestId('flow-undo'));
    await waitFor(() => expect(mockSave).toHaveBeenCalledTimes(3));
    expect((mockSave.mock.calls[2] as [unknown, number, number, Op[]])[3]).toMatchObject([{ op: 'link.create', from_step: 7, to_step: 8, label: 'Ya', kind: 'yes' }]);
    mockSave.mockResolvedValueOnce(ok(linked(7, null)));
    await waitFor(() => expect(screen.getByTestId('flow-undo').props.accessibilityState?.disabled).not.toBe(true));
    await fireEvent.press(screen.getByTestId('flow-undo'));
    await waitFor(() => expect(mockSave).toHaveBeenCalledTimes(4));
    expect((mockSave.mock.calls[3] as [unknown, number, number, Op[]])[3]).toEqual([{ op: 'link.delete', link_id: 51 }]);
  });

  it('saves a field typed and left without tapping another field', async () => {
    mockDocument.mockResolvedValue(doc());
    const edited = doc(4);
    edited.steps[0] = { ...edited.steps[0], menuPath: 'Accounting > Invoices' };
    mockSave.mockResolvedValueOnce(ok(edited));
    await render(<FlowEditorScreen id={12} />);
    await waitFor(() => expect(screen.getByTestId('flow-editor-mode-list')).toBeTruthy());
    await fireEvent.press(screen.getByTestId('flow-editor-mode-list'));
    await waitFor(() => expect(screen.getByTestId('flow-edit-step-7')).toBeTruthy());
    await fireEvent.press(screen.getByTestId('flow-edit-step-7'));
    await waitFor(() => expect(screen.getByTestId('flow-field-menu')).toBeTruthy());
    await fireEvent.changeText(screen.getByTestId('flow-field-menu'), 'Accounting > Invoices');
    screen.unmount();
    await waitFor(() => expect(mockSave).toHaveBeenCalledTimes(1));
    expect((mockSave.mock.calls[0] as [unknown, number, number, Op[]])[3]).toEqual([{ op: 'step.update', step_id: 7, patch: { menuPath: 'Accounting > Invoices' } }]);
  });

  it('does not carry a typed field into the next step', async () => {
    const two = doc();
    two.steps.push({ id: 8, no: 2, text: 'Catat', kind: 'step', system: 'odoo', systemName: '', menuPath: '', explanation: '', laneId: 'L1', links: [] });
    mockDocument.mockResolvedValue(two);
    const edited = doc(4);
    edited.steps.push({ ...two.steps[1] });
    edited.steps[0] = { ...edited.steps[0], text: 'Ketik di langkah tujuh' };
    mockSave.mockResolvedValueOnce(ok(edited));
    await render(<FlowEditorScreen id={12} />);
    await waitFor(() => expect(screen.getByTestId('flow-editor-mode-list')).toBeTruthy());
    await fireEvent.press(screen.getByTestId('flow-editor-mode-list'));
    await waitFor(() => expect(screen.getByTestId('flow-edit-step-7')).toBeTruthy());
    await fireEvent.press(screen.getByTestId('flow-edit-step-7'));
    await waitFor(() => expect(screen.getByTestId('flow-field-text')).toBeTruthy());
    await fireEvent.changeText(screen.getByTestId('flow-field-text'), 'Ketik di langkah tujuh');
    await fireEvent.press(screen.getByTestId('flow-edit-step-8'));
    await waitFor(() => expect(screen.getByTestId('flow-field-text').props.value).toBe('Catat'));
    expect((mockSave.mock.calls[0] as [unknown, number, number, Op[]])[3]).toEqual([{ op: 'step.update', step_id: 7, patch: { text: 'Ketik di langkah tujuh' } }]);
  });

  it('waits for the running save and sends the next one on the version it answered', async () => {
    const two = doc();
    two.steps.push({ id: 8, no: 2, text: 'Catat', kind: 'step', system: 'odoo', systemName: '', menuPath: '', explanation: '', laneId: 'L1', links: [] });
    mockDocument.mockResolvedValue(two);
    let answerFirst: (value: unknown) => void = () => undefined;
    const first = doc(4);
    first.steps.push({ ...two.steps[1] });
    first.steps[0] = { ...first.steps[0], text: 'Tujuh baru' };
    mockSave.mockImplementationOnce(() => new Promise((resolve) => (answerFirst = resolve)));
    const second = doc(5);
    second.steps.push({ ...two.steps[1], text: 'Delapan baru' });
    second.steps[0] = { ...first.steps[0] };
    mockSave.mockResolvedValueOnce(ok(second));
    await render(<FlowEditorScreen id={12} />);
    await waitFor(() => expect(screen.getByTestId('flow-editor-mode-list')).toBeTruthy());
    await fireEvent.press(screen.getByTestId('flow-editor-mode-list'));
    await waitFor(() => expect(screen.getByTestId('flow-edit-step-7')).toBeTruthy());
    await fireEvent.press(screen.getByTestId('flow-edit-step-7'));
    await waitFor(() => expect(screen.getByTestId('flow-field-text')).toBeTruthy());
    await fireEvent.changeText(screen.getByTestId('flow-field-text'), 'Tujuh baru');
    await fireEvent.press(screen.getByTestId('flow-edit-step-8'));
    await waitFor(() => expect(mockSave).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(screen.getByTestId('flow-field-text').props.value).toBe('Catat'));
    await fireEvent.changeText(screen.getByTestId('flow-field-text'), 'Delapan baru');
    await fireEvent.press(screen.getByTestId('flow-edit-step-7'));
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(mockSave).toHaveBeenCalledTimes(1);
    answerFirst(ok(first));
    await waitFor(() => expect(mockSave).toHaveBeenCalledTimes(2));
    const [, , base, ops] = mockSave.mock.calls[1] as [unknown, number, number, Op[]];
    expect(base).toBe(4);
    expect(ops).toEqual([{ op: 'step.update', step_id: 8, patch: { text: 'Delapan baru' } }]);
  });

  it('adds a named lane after the last one and refuses to remove a lane that still holds steps', async () => {
    mockDocument.mockResolvedValue(doc());
    mockPrompt.mockResolvedValueOnce('Treasury PLN Pusat').mockResolvedValueOnce('Pelanggan');
    const added = doc(4);
    added.lanes.push({ id: 'L3', name: 'Treasury PLN Pusat', role: 'Pelanggan', unit: '' });
    mockSave.mockResolvedValueOnce(ok(added, [{ index: 0, stepId: null, linkId: null, laneId: 'L3' }]));
    await render(<FlowEditorScreen id={12} />);
    await waitFor(() => expect(screen.getByTestId('flow-lanes')).toBeTruthy());
    await fireEvent.press(screen.getByTestId('flow-lanes'));
    await waitFor(() => expect(screen.getByTestId('flow-lane-add')).toBeTruthy());
    await fireEvent.press(screen.getByTestId('flow-lane-add'));
    await waitFor(() => expect(mockSave).toHaveBeenCalledTimes(1));
    expect((mockSave.mock.calls[0] as [unknown, number, number, Op[]])[3]).toEqual([{ op: 'lane.create', lane: { name: 'Treasury PLN Pusat', role: 'Pelanggan' }, after_lane: 'L2' }]);
    await waitFor(() => expect(screen.getByTestId('flow-lane-row-L3')).toBeTruthy());
    await fireEvent.press(screen.getByTestId('flow-lane-remove-L1'));
    expect(mockSave).toHaveBeenCalledTimes(1);
    mockSave.mockResolvedValueOnce(ok(doc(5)));
    await waitFor(() => expect(screen.getByTestId('flow-undo').props.accessibilityState?.disabled).not.toBe(true));
    await fireEvent.press(screen.getByTestId('flow-undo'));
    await waitFor(() => expect(mockSave).toHaveBeenCalledTimes(2));
    expect((mockSave.mock.calls[1] as [unknown, number, number, Op[]])[3]).toEqual([{ op: 'lane.delete', lane_id: 'L3' }]);
  });

  it('moves a step to any lane from the lane list, the first lane included', async () => {
    const two = doc();
    two.steps[0] = { ...two.steps[0], laneId: 'L2' };
    mockDocument.mockResolvedValue(two);
    mockChoose.mockResolvedValueOnce('L1');
    mockSave.mockResolvedValueOnce(ok(doc(4)));
    await render(<FlowEditorScreen id={12} />);
    await waitFor(() => expect(screen.getByTestId('flow-editor-mode-list')).toBeTruthy());
    await fireEvent.press(screen.getByTestId('flow-editor-mode-list'));
    await waitFor(() => expect(screen.getByTestId('flow-edit-step-7')).toBeTruthy());
    await fireEvent.press(screen.getByTestId('flow-edit-step-7'));
    await waitFor(() => expect(screen.getByTestId('flow-lane')).toBeTruthy());
    await fireEvent.press(screen.getByTestId('flow-lane'));
    await waitFor(() => expect(mockSave).toHaveBeenCalledTimes(1));
    expect((mockSave.mock.calls[0] as [unknown, number, number, Op[]])[3]).toEqual([{ op: 'step.move', step_id: 7, lane_id: 'L1', after_step: null }]);
  });

  it('reports a server refusal on undo as stale, not offline', async () => {
    const { ApiError } = jest.requireActual('../src/api/odoo');
    mockDocument.mockResolvedValue(doc());
    const added = doc(4);
    added.steps.push({ id: 99, no: null, text: '', kind: 'step', system: 'odoo', systemName: '', menuPath: '', explanation: '', laneId: 'L1', links: [] });
    mockSave.mockResolvedValueOnce(ok(added, [{ index: 0, stepId: 99, linkId: null }]));
    await render(<FlowEditorScreen id={12} />);
    await waitFor(() => expect(screen.getByTestId('flow-add-first')).toBeTruthy());
    await fireEvent.press(screen.getByTestId('flow-add-first'));
    await waitFor(() => expect(mockSave).toHaveBeenCalledTimes(1));
    mockSave.mockRejectedValueOnce(new ApiError('step_invalid', 400, null));
    await waitFor(() => expect(screen.getByTestId('flow-undo').props.accessibilityState?.disabled).not.toBe(true));
    await fireEvent.press(screen.getByTestId('flow-undo'));
    await waitFor(() => expect(screen.getByTestId('flow-notice')).toBeTruthy());
    expect(screen.getByTestId('flow-notice')).toHaveTextContent(/saved first/);
  });

  it('creates a branch with the Ya label chosen in the dialog', async () => {
    mockDocument.mockResolvedValue(doc());
    const added = doc(4);
    added.steps.push({ id: 99, no: null, text: '', kind: 'step', system: 'odoo', systemName: '', menuPath: '', explanation: '', laneId: 'L1', links: [] });
    mockSave.mockResolvedValueOnce(ok(added, [{ index: 0, stepId: 99, linkId: null }]));
    mockChoose.mockResolvedValue('ya');
    await render(<FlowEditorScreen id={12} />);
    await waitFor(() => expect(screen.getByTestId('flow-add-first')).toBeTruthy());
    await fireEvent.press(screen.getByTestId('flow-add-first'));
    await waitFor(() => expect(screen.getByTestId('flow-add-link')).toBeTruthy());
    mockSave.mockResolvedValueOnce(ok(added));
    await fireEvent.press(screen.getByTestId('flow-add-link'));
    await waitFor(() => expect(screen.getByTestId('flow-link-target-7')).toBeTruthy());
    await fireEvent.press(screen.getByTestId('flow-link-target-7'));
    await waitFor(() => expect(mockSave).toHaveBeenCalledTimes(2));
    const [, , , ops] = mockSave.mock.calls[1] as [unknown, number, number, Op[]];
    expect(ops).toEqual([{ op: 'link.create', from_step: 99, to_step: 7, to_flow: null, label: 'Ya', kind: 'yes' }]);
  });

  it('links the next step without a label when Next is chosen', async () => {
    mockDocument.mockResolvedValue(doc());
    const added = doc(4);
    added.steps.push({ id: 99, no: null, text: '', kind: 'step', system: 'odoo', systemName: '', menuPath: '', explanation: '', laneId: 'L1', links: [] });
    mockSave.mockResolvedValueOnce(ok(added, [{ index: 0, stepId: 99, linkId: null }]));
    mockChoose.mockResolvedValue('next');
    await render(<FlowEditorScreen id={12} />);
    await waitFor(() => expect(screen.getByTestId('flow-add-first')).toBeTruthy());
    await fireEvent.press(screen.getByTestId('flow-add-first'));
    await waitFor(() => expect(screen.getByTestId('flow-add-link')).toBeTruthy());
    mockSave.mockResolvedValueOnce(ok(added));
    await fireEvent.press(screen.getByTestId('flow-add-link'));
    await waitFor(() => expect(screen.getByTestId('flow-link-target-7')).toBeTruthy());
    await fireEvent.press(screen.getByTestId('flow-link-target-7'));
    await waitFor(() => expect(mockSave).toHaveBeenCalledTimes(2));
    expect((mockSave.mock.calls[1] as [unknown, number, number, Op[]])[3]).toEqual([{ op: 'link.create', from_step: 99, to_step: 7, to_flow: null, label: '', kind: 'flow' }]);
  });

  it('tells the user when the server keeps another editor version', async () => {
    mockDocument.mockResolvedValue(doc());
    mockSave.mockResolvedValue({ kind: 'conflict', answer: { version: 5, doc: doc(5), conflicts: [{ stepId: 7, field: 'text', mine: 'Terima', theirs: 'Terima barang' }], applied: [] } });
    await render(<FlowEditorScreen id={12} />);
    await waitFor(() => expect(screen.getByTestId('flow-add-first')).toBeTruthy());
    await fireEvent.press(screen.getByTestId('flow-add-first'));
    await waitFor(() => expect(screen.getByTestId('flow-conflicts')).toBeTruthy());
    expect(screen.getByText(/Terima barang/)).toBeTruthy();
  });

  it('refuses to edit a locked flow and shows why', async () => {
    mockDocument.mockResolvedValue(doc(4, 'locked'));
    await render(<FlowEditorScreen id={12} />);
    await waitFor(() => expect(screen.getByTestId('flow-editor-empty')).toBeTruthy());
    expect(screen.getByText('This flow is locked')).toBeTruthy();
  });
});
