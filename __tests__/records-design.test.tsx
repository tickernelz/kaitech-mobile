import { fireEvent, render, screen, within } from '@testing-library/react-native';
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
let mockShown: typeof mockPage = mockPage;
const mockPaths: string[] = [];
jest.mock('../src/api/resource', () => ({
  useResource: (path: string) => {
    mockPaths.push(path);
    return { data: path === 'discovery.programmes' ? [{ id: 5, name: 'Gudang Contoh' }] : mockShown, loading: false, error: undefined, refresh: jest.fn() };
  },
}));
const mockRetry = jest.fn(async (_key: string) => undefined);
jest.mock('../src/features/mom/uploads', () => ({
  useUploads: () => [{ key: 'k1', state: 'sending' }, { key: 'k3', state: 'failed', recordingId: 3 }, { key: 'k9', state: 'failed', recordingId: 2 }],
  retryable: (upload: { state: string; recordingId?: number }) => upload.state === 'failed' && !!upload.recordingId,
  retry: (key: string) => mockRetry(key),
}));
jest.mock('../src/features/mom/parts', () => ({ UploadCard: () => null }));

require('../src/i18n');
const { RecordsScreen } = require('../src/features/mom/RecordsScreen') as typeof import('../src/features/mom/RecordsScreen');

const oneLine = (state: string) => ({ ...mockPage, total: 1, lines: [{ id: 1, title: 'Notulen rapat', state, detail: '3 Nov', meetingId: 7 }] });

beforeEach(() => {
  mockShown = mockPage;
  mockPaths.length = 0;
  mockRetry.mockClear();
});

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

  it('gives the Minutes list the same card with its own tile icon tinted by state, and no record or upload buttons', async () => {
    mockShown = oneLine('transcribed');
    await render(<RecordsScreen kind="minutes" />);
    const colors = colorsFor('light');
    const tile = screen.getByTestId('mom-record-tile-1');
    expect(StyleSheet.flatten(tile.props.style).backgroundColor).toBe(colors.okBand);
    expect(within(tile).getByTestId('icon-minutes', { includeHiddenElements: true })).toBeTruthy();
    expect(within(tile).queryByTestId('icon-checkCircle', { includeHiddenElements: true })).toBeNull();
    expect(StyleSheet.flatten(screen.getByTestId('mom-record-segment-1').props.style)).toMatchObject({ borderTopWidth: 1, borderBottomWidth: 1, borderTopLeftRadius: 10, borderBottomLeftRadius: 10 });
    expect(screen.queryByTestId('records-record')).toBeNull();
    expect(screen.queryByTestId('records-upload')).toBeNull();
    expect(screen.queryByTestId('mom-record-rule')).toBeNull();
  });

  it('offers Try again only on a failed recording whose file the phone still holds, and it sends that file again', async () => {
    await render(<RecordsScreen kind="recordings" />);
    expect(screen.queryByTestId('mom-record-retry-1')).toBeNull();
    expect(screen.queryByTestId('mom-record-retry-2')).toBeNull();
    const retry = screen.getByTestId('mom-record-retry-3');
    expect(retry).toHaveTextContent('Try again');
    await fireEvent.press(retry);
    expect(mockRetry).toHaveBeenCalledWith('k3');
  });

  it('the programme chip in the bar narrows the list to one programme', async () => {
    await render(<RecordsScreen kind="recordings" />);
    expect(screen.getByTestId('mom-records-programme')).toHaveTextContent('All programmes');
    await fireEvent.press(screen.getByTestId('mom-records-programme'));
    await fireEvent.press(screen.getByTestId('mom-records-programme-sheet-5'));
    expect(screen.getByTestId('mom-records-programme')).toHaveTextContent('Gudang Contoh');
    expect(mockPaths.at(-1)).toMatch(/^mom\.records\.recordings\.5\./);
  });

  it('keeps Removals rows in the card but not pressable', async () => {
    mockShown = oneLine('failed');
    await render(<RecordsScreen kind="removals" />);
    expect(screen.getByTestId('mom-record-1')).toBeDisabled();
    const tile = screen.getByTestId('mom-record-tile-1');
    expect(within(tile).getByTestId('icon-trash', { includeHiddenElements: true })).toBeTruthy();
    expect(StyleSheet.flatten(tile.props.style).backgroundColor).toBe(colorsFor('light').dangerBand);
  });
});
