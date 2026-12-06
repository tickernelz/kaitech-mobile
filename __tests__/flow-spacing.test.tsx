import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { FlowEditorScreen } from '../src/features/flow/FlowEditorScreen';
import { FlowScreen } from '../src/features/flow/FlowScreen';
import type { FlowDoc } from '../src/features/flow/model';

require('../src/i18n');

const fieldGap = 12;
const pagePadding = 16;

const mockDocument = jest.fn<Promise<FlowDoc>, []>();
const mockSave = jest.fn();
const mockNotify = jest.fn();
const mockPrompt = jest.fn();
const mockChoose = jest.fn();
const mockLock = jest.fn();
const mockVersions = jest.fn();

jest.mock('expo-sqlite/kv-store', () => ({ __esModule: true, default: { getItemSync: () => null, setItemSync: () => undefined, removeItemSync: () => undefined } }));
jest.mock('expo-network', () => require('./fixtures/network').expoNetwork);
jest.mock('../src/theme/reduceMotion', () => ({ useReduceMotion: () => true }));
jest.mock('react-native-keyboard-controller', () => ({
  useKeyboardState: (pick: (state: { isVisible: boolean; height: number }) => unknown) => pick({ isVisible: false, height: 0 }),
  KeyboardAvoidingView: jest.requireActual('react-native').View,
}));
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: jest.fn() }),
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
  return { __esModule: true, default: { View }, Easing: chain(), useReducedMotion: () => true, useSharedValue: (value: unknown) => ({ get: () => value, set: () => undefined, value }), useAnimatedStyle: (style: () => object) => style(), withTiming: (value: unknown) => value, withSpring: (value: unknown) => value, interpolate: (value: number) => value };
});
jest.mock('react-native-gesture-handler', () => {
  const { View } = require('react-native');
  const gesture = () => ({});
  return { GestureDetector: ({ children }: { children: unknown }) => <View>{children as never}</View>, usePanGesture: gesture, usePinchGesture: gesture, useTapGesture: gesture, useSimultaneousGestures: gesture, useExclusiveGestures: gesture };
});
jest.mock('react-native-worklets', () => ({ scheduleOnRN: () => undefined }));
jest.mock('react-native/Libraries/Components/RefreshControl/RefreshControl', () => {
  const { View } = jest.requireActual('react-native');
  const Control = (props: object) => <View {...props} />;
  return { __esModule: true, default: Control };
});
jest.mock('../src/auth/session', () => ({ useSession: () => ({ active: mockAccount }), onAccountForgotten: () => undefined, accountKnown: () => true }));
jest.mock('../src/ui/dialog', () => {
  const actual = jest.requireActual('../src/ui/dialog');
  return { ...actual, notify: (text: string) => mockNotify(text), confirm: () => Promise.resolve(true), prompt: () => mockPrompt(), choose: () => mockChoose() };
});
jest.mock('../src/features/chat/chat', () => ({ onRealtimeNotifications: () => () => undefined, subscribeRealtimeChannel: () => () => undefined }));
jest.mock('../src/features/flow/api', () => ({
  document: () => mockDocument(),
  save: (...args: unknown[]) => mockSave(...args),
  streams: () => Promise.resolve({ may: { create: true, edit: true, lock: true }, streams: [] }),
  create: jest.fn(),
  lock: (...args: unknown[]) => mockLock(...args),
  unlock: jest.fn(),
  versions: () => mockVersions(),
  version: jest.fn(),
  importFrom: jest.fn(),
  exportPath: (id: number) => `/kaitech_mobile/flow/${id}/export.pdf`,
  exportName: () => 'TD-01-v4.pdf',
}));

let mockAccount = { id: 'u_spacing', origin: 'https://lab0.test', db: 'lab0', userId: 2, partnerId: 3, deviceId: 5, name: 'Admin', login: 'admin@example.com', signedInAt: 0, access: { role: 'admin', capabilities: ['team'] } };

function doc(status: 'draft' | 'locked' = 'draft'): FlowDoc {
  return {
    flow: { id: 12, code: 'TD-01', reference: '', title: 'A', stream: 'Finance', status, version: 3, updatedAt: 'now', locked: null, may: { edit: status !== 'locked', lock: true, unlock: false, explain: true, export: true } },
    lanes: [{ id: 'L1', name: 'Gudang', role: 'Staff', unit: 'Logistik' }],
    steps: [{ id: 7, no: 1, text: 'Terima', kind: 'step', system: 'odoo', systemName: 'Odoo', menuPath: '', explanation: '', laneId: 'L1', links: [] }],
    layouts: {
      executive: { width: 0, height: 0, editable: false, lanes: [], boxes: {}, edges: [] },
      detail: { width: 0, height: 0, editable: false, lanes: [], boxes: {}, edges: [] },
      swimlane: { width: 0, height: 0, editable: false, lanes: [], boxes: {}, edges: [] },
    },
  };
}

type Node = { type: string; props: Record<string, unknown>; children: Array<Node | string> | null };

function flat(node: Node): Record<string, unknown> {
  return (StyleSheet.flatten(node.props.style as never) ?? {}) as Record<string, unknown>;
}

function px(value: unknown): number {
  return typeof value === 'number' ? value : 0;
}

function inputsOf(tree: Node): Node[] {
  const found: Node[] = [];
  const visit = (node: Node) => {
    if (typeof node.props.onChangeText === 'function') found.push(node);
    (node.children ?? []).forEach((child) => {
      if (typeof child !== 'string') visit(child);
    });
  };
  visit(tree);
  return found;
}

function parentsOf(tree: Node): Map<Node, Node> {
  const parents = new Map<Node, Node>();
  const visit = (node: Node) => {
    (node.children ?? []).forEach((child) => {
      if (typeof child === 'string') return;
      parents.set(child, node);
      visit(child);
    });
  };
  visit(tree);
  return parents;
}

function styleWithContainer(node: Node): Record<string, unknown> {
  const container = node.props.contentContainerStyle ? ((StyleSheet.flatten(node.props.contentContainerStyle as never) ?? {}) as Record<string, unknown>) : {};
  return { ...flat(node), ...container };
}

function ancestry(node: Node, parents: Map<Node, Node>): Node[] {
  const chain: Node[] = [];
  let current: Node | undefined = node;
  while (current) {
    chain.push(current);
    current = parents.get(current);
  }
  return chain;
}

function between(prev: Node, next: Node, parents: Map<Node, Node>): { gap: number; axis: 'row' | 'column' } | null {
  const first = ancestry(prev, parents);
  const second = ancestry(next, parents);
  const secondSet = new Set(second);
  const index = first.findIndex((node) => secondSet.has(node));
  if (index < 0) return null;
  const common = first[index];
  let gap = 0;
  for (let at = 0; at < index; at += 1) gap += px(flat(first[at]).marginBottom) + px(flat(first[at]).paddingBottom);
  const limit = second.indexOf(common);
  for (let at = 0; at < limit; at += 1) gap += px(flat(second[at]).marginTop) + px(flat(second[at]).paddingTop);
  const container = styleWithContainer(common);
  const axis = container.flexDirection === 'row' ? 'row' : 'column';
  gap += axis === 'row' ? Math.max(px(container.columnGap), px(container.gap)) : Math.max(px(container.rowGap), px(container.gap));
  return { gap, axis };
}

function horizontalPadding(node: Node, parents: Map<Node, Node>): number {
  let current = parents.get(node);
  while (current) {
    const style = styleWithContainer(current);
    const padding = style.paddingHorizontal ?? style.paddingLeft ?? style.paddingStart;
    if (typeof padding === 'number') return padding;
    current = parents.get(current);
  }
  return 0;
}

const formActions = ['flow-add-step', 'flow-remove-step', 'flow-add-link', 'flow-add-first', 'flow-lock-confirm', 'flow-lane-add'];

function controlsOf(tree: Node): Node[] {
  const found: Node[] = [];
  const visit = (node: Node) => {
    const testID = String(node.props.testID ?? '');
    if (typeof node.props.onChangeText === 'function' || formActions.includes(testID)) found.push(node);
    (node.children ?? []).forEach((child) => {
      if (typeof child !== 'string') visit(child);
    });
  };
  visit(tree);
  return found;
}

function audit(tree: Node): string[] {
  const parents = parentsOf(tree);
  const controls = controlsOf(tree);
  const problems: string[] = [];
  controls.forEach((control, index) => {
    const id = String(control.props.testID ?? `control ${index}`);
    if (typeof control.props.onChangeText === 'function') {
      const padding = horizontalPadding(control, parents);
      if (padding < pagePadding) problems.push(`${id}: page padding ${padding} dp, under ${pagePadding} dp`);
    }
    const next = controls[index + 1];
    if (!next) return;
    const measured = between(control, next, parents);
    if (!measured) return;
    if (measured.gap < fieldGap) problems.push(`${id} to ${String(next.props.testID)}: ${measured.gap} dp apart across ${measured.axis}, under ${fieldGap} dp`);
  });
  return problems;
}

function tree(): Node {
  const json = screen.toJSON();
  return (Array.isArray(json) ? { type: 'root', props: {}, children: json } : (json as Node));
}

beforeEach(() => {
  [mockDocument, mockSave, mockNotify, mockPrompt, mockChoose, mockLock, mockVersions].forEach((mock) => mock.mockReset());
});

describe('form spacing on the flow screens', () => {
  it('keeps the step sheet fields at least 12 dp apart and 16 dp from the page edge', async () => {
    mockDocument.mockResolvedValue(doc());
    await render(<FlowEditorScreen id={12} />);
    await waitFor(() => expect(screen.getByTestId('flow-editor-mode-list')).toBeTruthy());
    await fireEvent.press(screen.getByTestId('flow-editor-mode-list'));
    await waitFor(() => expect(screen.getByTestId('flow-edit-step-7')).toBeTruthy());
    await fireEvent.press(screen.getByTestId('flow-edit-step-7'));
    await waitFor(() => expect(screen.getByTestId('flow-field-text')).toBeTruthy());
    expect(inputsOf(tree()).length).toBeGreaterThanOrEqual(3);
    expect(audit(tree())).toEqual([]);
  });

  it('keeps the lock sheet fields at least 12 dp apart and 16 dp from the page edge', async () => {
    mockDocument.mockResolvedValue(doc());
    await render(<FlowScreen id={12} />);
    await waitFor(() => expect(screen.getByTestId('flow-lock')).toBeTruthy());
    await fireEvent.press(screen.getByTestId('flow-lock'));
    await waitFor(() => expect(screen.getByTestId('flow-signer-name')).toBeTruthy());
    expect(inputsOf(tree()).length).toBeGreaterThanOrEqual(3);
    expect(audit(tree())).toEqual([]);
  });

  it('keeps the lane sheet padded with its add button clear of the rows', async () => {
    mockDocument.mockResolvedValue(doc());
    await render(<FlowEditorScreen id={12} />);
    await waitFor(() => expect(screen.getByTestId('flow-lanes')).toBeTruthy());
    await fireEvent.press(screen.getByTestId('flow-lanes'));
    await waitFor(() => expect(screen.getByTestId('flow-lane-add')).toBeTruthy());
    expect(audit(tree())).toEqual([]);
  });
});
