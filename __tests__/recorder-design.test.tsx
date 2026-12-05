import { render, screen, within } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { colorsFor } from '../src/theme/tokens';

jest.mock('../src/theme/reduceMotion', () => ({ useReduceMotion: () => true }));
jest.mock('expo-sqlite/kv-store', () => ({ __esModule: true, default: { getItemSync: () => null, setItemSync: () => undefined, removeItemSync: () => undefined } }));
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn(), back: jest.fn(), canGoBack: () => true, replace: jest.fn() }) }));
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
jest.mock('react-native-worklets', () => ({ scheduleOnRN: (fn: (...args: unknown[]) => void, ...args: unknown[]) => fn(...args) }));
jest.mock('react-native-reanimated', () => {
  const { View } = require('react-native');
  const chain = (): unknown => new Proxy(() => undefined, { get: () => chain(), apply: () => chain() });
  return { __esModule: true, default: { View }, Easing: chain(), useReducedMotion: () => true, useSharedValue: (value: unknown) => ({ get: () => value, set: () => undefined, value }), useAnimatedStyle: (style: () => object) => style(), withTiming: (value: unknown) => value };
});
const mockRecording = {
  key: 'r1',
  title: 'Rapat Gap Sales',
  programme: { id: 1, name: 'Gudang Contoh' },
  startedAt: 0,
  phase: 'recording',
  durationMs: 2537000,
  bitRate: 128000,
  consentAt: Date.UTC(2026, 11, 5, 2, 2),
  markers: [
    { id: 'm1', atMs: 760000, text: 'Stok selisih disebut Budi' },
    { id: 'm2', atMs: 1625000, text: 'Approval PO, dua orang' },
  ],
};
jest.mock('../src/features/mom/recorder', () => ({
  clock: (ms: number) => String(Math.round(ms / 1000)),
  describeMarker: jest.fn(),
  discardRecording: jest.fn(),
  mark: jest.fn(),
  pause: jest.fn(),
  resume: jest.fn(),
  stop: jest.fn(),
  useRecorderClock: (_active: boolean, bars = 36) => ({ durationMs: 2537000, levels: Array.from({ length: bars }, () => 0.5) }),
  useRecording: () => mockRecording,
}));

require('../src/i18n');
const { RecorderScreen } = require('../src/features/mom/RecorderScreen') as typeof import('../src/features/mom/RecorderScreen');

describe('Live recording as the design draws it (Rekam langsung)', () => {
  it('shows a 46/54 timer, a 64 dp waveform of 3 dp bars, neutral fact chips and the consent note with its icon', async () => {
    await render(<RecorderScreen />);
    const colors = colorsFor('light');
    expect(StyleSheet.flatten(screen.getByTestId('recorder-time').props.style)).toMatchObject({ fontSize: 46, lineHeight: 54 });
    const wave = screen.getByTestId('waveform', { includeHiddenElements: true });
    expect(StyleSheet.flatten(wave.props.style)).toMatchObject({ height: 64, gap: 3 });
    expect(wave.children).toHaveLength(60);
    const facts = within(screen.getByTestId('recorder-facts')).getAllByText(/./);
    expect(facts).toHaveLength(3);
    expect(facts.map((fact) => fact.props.children)).toEqual(['AAC mono 128 kbps', '±38.7 MB', 'Screen can turn off']);
    expect(StyleSheet.flatten(facts[0].parent?.props.style).backgroundColor).toBe(colors.neutralBand);
    const consent = screen.getByTestId('recorder-consent');
    expect(StyleSheet.flatten(consent.props.style)).toMatchObject({ backgroundColor: colors.okBand, paddingVertical: 10, paddingHorizontal: 12, gap: 10, borderRadius: 10 });
    expect(within(consent).getByTestId('icon-checkCircle', { includeHiddenElements: true })).toBeTruthy();
  });

  it('draws 60 dp mark and pause buttons, a 76 dp stop without a ring, and markers as rows with a flag tile and a 1 dp rule from 64 dp', async () => {
    await render(<RecorderScreen />);
    const colors = colorsFor('light');
    const round = (testID: string) => StyleSheet.flatten(screen.getByTestId(testID).props.style);
    expect([round('recorder-mark').width, round('recorder-pause').width]).toEqual([60, 60]);
    expect(round('recorder-stop')).toMatchObject({ width: 76, height: 76, borderWidth: 0, backgroundColor: colors.danger });
    const rules = screen.getAllByTestId('marker-rule');
    expect(rules).toHaveLength(1);
    expect(StyleSheet.flatten(rules[0].props.style)).toMatchObject({ height: 1, marginLeft: 64 });
    expect(StyleSheet.flatten(within(screen.getByTestId('marker-m1')).getByTestId('icon-flag', { includeHiddenElements: true }).parent?.props.style).backgroundColor).toBe(colors.neutralBand);
    expect(screen.getByText('Markers')).toBeTruthy();
  });
});
