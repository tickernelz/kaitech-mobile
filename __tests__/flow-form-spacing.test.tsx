import { StyleSheet } from 'react-native';
import { flowEditorStyles } from '../src/features/flow/FlowEditorScreen';

jest.mock('expo-sqlite/kv-store', () => ({ __esModule: true, default: { getItemSync: () => null, setItemSync: () => undefined, removeItemSync: () => undefined } }));
jest.mock('expo-network', () => require('./fixtures/network').expoNetwork);
jest.mock('../src/theme/reduceMotion', () => ({ useReduceMotion: () => true }));
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: jest.fn() }), useLocalSearchParams: () => ({ id: '7' }), useFocusEffect: () => undefined }));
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
jest.mock('../src/auth/session', () => ({ useSession: () => ({ active: null }), onAccountForgotten: () => undefined, accountKnown: () => true, markExpired: () => undefined, tokenFor: () => Promise.resolve('t') }));
jest.mock('../src/features/flow/api', () => ({ document: jest.fn(), save: jest.fn(), lock: jest.fn(), unlock: jest.fn(), versions: jest.fn(), exportPath: () => '', exportName: () => '' }));

const shape = (key: keyof typeof flowEditorStyles) => (StyleSheet.flatten(flowEditorStyles[key]) ?? {}) as Record<string, number>;

const MIN_GAP = 12;
const MIN_FIELD_GAP = 8;
const PAGE = 16;

test('the flow editor keeps the page padding its screens open with', () => {
  for (const key of ['controls', 'listContent'] as const) {
    expect([key, shape(key).paddingHorizontal ?? 0]).toEqual([key, PAGE]);
  }
});

test('the step sheet spaces its fields apart', () => {
  expect(shape('fields').gap ?? 0).toBeGreaterThanOrEqual(MIN_GAP);
  expect(shape('chipBlock').gap ?? 0).toBeGreaterThanOrEqual(MIN_FIELD_GAP);
  expect(shape('chipBlock').paddingTop ?? 0).toBeGreaterThanOrEqual(MIN_FIELD_GAP);
});

test('the step sheet keeps its buttons apart', () => {
  expect(shape('sheetActions').gap ?? 0).toBeGreaterThanOrEqual(MIN_GAP);
  expect(shape('sheetFooter').gap ?? 0).toBeGreaterThanOrEqual(MIN_GAP);
});

test('nothing in the flow editor packs its controls tighter than the contract', () => {
  const tight = Object.entries(flowEditorStyles)
    .map(([key, style]) => [key, ((StyleSheet.flatten(style as never) ?? {}) as Record<string, number>).gap ?? 0] as const)
    .filter(([key, gap]) => ['fields', 'chipBlock', 'sheetActions', 'sheetFooter'].includes(key) && gap < MIN_FIELD_GAP);
  expect(tight).toEqual([]);
});
