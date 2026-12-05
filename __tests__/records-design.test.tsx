import { render, screen, within } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { measureRendered } from './fixtures/measure';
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
jest.mock('react-native/Libraries/Components/RefreshControl/RefreshControl', () => {
  const { View } = jest.requireActual('react-native');
  const Control = (props: object) => <View {...props} />;
  return { __esModule: true, default: Control };
});
jest.mock('../src/auth/session', () => ({ useSession: () => ({ active: { id: 'u1_a' } }), onAccountForgotten: () => () => undefined }));
const mockPage = {
  total: 3,
  states: [
    { key: 'uploading', label: 'Uploading' },
    { key: 'transcribed', label: 'Transcribed' },
    { key: 'failed', label: 'Failed' },
  ],
  lines: [
    { id: 1, title: 'rapat-gudang.m4a', state: 'uploading', detail: '412 MB', meetingId: 7 },
    { id: 2, title: 'rapat-kickoff.m4a', state: 'transcribed', detail: '6 follow-ups', meetingId: 8 },
    { id: 3, title: 'rapat-ap.m4a', state: 'failed', detail: '190 MB', meetingId: 9 },
  ],
};
jest.mock('../src/api/resource', () => ({ useResource: () => ({ data: mockPage, loading: false, error: undefined, refresh: jest.fn() }) }));
jest.mock('../src/features/mom/uploads', () => ({ useUploads: () => [{ key: 'k1', state: 'sending' }] }));
jest.mock('../src/features/mom/parts', () => ({ UploadCard: () => null }));

require('../src/i18n');
const { RecordsScreen } = require('../src/features/mom/RecordsScreen') as typeof import('../src/features/mom/RecordsScreen');

describe('Recordings as the design draws them (Rekaman)', () => {
  it('shows the safe-close note with its icon, one card of 71 dp rows with 1 dp rules from 64 dp, and tiles tinted by state', async () => {
    const view = await render(<RecordsScreen kind="recordings" />);
    const colors = colorsFor('light');
    const note = screen.getByTestId('mom-records-safe');
    expect(StyleSheet.flatten(note.props.style)).toMatchObject({ backgroundColor: colors.okBand, paddingVertical: 10, paddingHorizontal: 12, gap: 10, borderRadius: 10 });
    expect(within(note).getByTestId('icon-checkCircle', { includeHiddenElements: true })).toBeTruthy();
    const segment = (id: number) => StyleSheet.flatten(screen.getByTestId(`mom-record-segment-${id}`).props.style);
    expect(segment(1)).toMatchObject({ borderTopWidth: 1, borderTopLeftRadius: 10, backgroundColor: colors.surface });
    expect(segment(2).borderTopWidth).toBeUndefined();
    expect(segment(3)).toMatchObject({ borderBottomWidth: 1, borderBottomLeftRadius: 10 });
    const rules = screen.getAllByTestId('mom-record-rule');
    expect(rules).toHaveLength(2);
    expect(StyleSheet.flatten(rules[0].props.style)).toMatchObject({ height: 1, marginLeft: 64 });
    const tile = (id: number) => StyleSheet.flatten(screen.getByTestId(`mom-record-tile-${id}`).props.style).backgroundColor;
    expect([tile(1), tile(2), tile(3)]).toEqual([colors.select, colors.okBand, colors.dangerBand]);
    const box = measureRendered(view.toJSON(), 412);
    expect(box['mom-record-1'].height).toBe(71);
  });
});
