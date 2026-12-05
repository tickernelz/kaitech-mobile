import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { measureRendered } from './fixtures/measure';
import { avatarTint, colorsFor } from '../src/theme/tokens';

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
const mockDetail = {
  meeting_id: 9,
  meeting: 'Rapat Gap Sales',
  programme: 'Gudang Contoh',
  programmeId: 1,
  day: '2026-11-03',
  chip: 'generated',
  chipLabel: 'Draft',
  generated: true,
  recordings: [],
  summary: {},
  items: [
    { id: 1, type: 'decision', typeLabel: 'Decision', title: 'Approval PO di atas Rp50 juta dipisah', description: '', quote: 'Approval PO selalu lambat.', at: '14.32', speaker: 'Budi', status: 'draft', statusLabel: 'Draft' },
    { id: 2, type: 'decision', typeLabel: 'Decision', title: 'Retur dicatat di sistem', description: '', quote: '', at: '14.50', speaker: 'Sari', status: 'draft', statusLabel: 'Draft' },
  ],
};
jest.mock('../src/api/resource', () => ({ useResource: (key: string) => ({ data: key.startsWith('mom.detail') ? mockDetail : undefined, loading: false, error: undefined, refresh: jest.fn() }) }));
jest.mock('../src/features/mom/recorder', () => ({ useRecording: () => null }));
jest.mock('../src/features/mom/playback', () => ({ usePlayback: () => ({ status: { playing: false }, play: jest.fn() }), PlayerBar: () => null }));
jest.mock('../src/features/mom/FinalPanel', () => ({ FinalPanel: () => null }));
jest.mock('../src/features/mom/MeetingMenu', () => ({ MeetingMenu: () => null }));
jest.mock('../src/features/mom/MinutesExtras', () => ({ ItemExtra: () => null, ItemFilters: () => null, MinutesBar: () => null, MinutesLinks: () => null }));

require('../src/i18n');
const { MeetingView, speakerSeed } = require('../src/features/mom/MeetingView') as typeof import('../src/features/mom/MeetingView');

describe('MoM meeting as the design draws it (MoM · Draf)', () => {
  it('heads with a 22/28 title, a warnBand note with its icon, and numbered items with quote, speaker and a full-width rule', async () => {
    const view = await render(<MeetingView meeting={9} back />);
    expect(StyleSheet.flatten(screen.getByTestId('meeting-title').props.style)).toMatchObject({ fontSize: 22, lineHeight: 28 });
    await act(async () => fireEvent.press(screen.getByTestId('meeting-tab-items')));
    const colors = colorsFor('light');
    const banner = StyleSheet.flatten(screen.getByTestId('meeting-banner').props.style);
    expect(banner).toMatchObject({ backgroundColor: colors.warnBand, borderRadius: 10, paddingVertical: 10, paddingHorizontal: 12, gap: 10 });
    expect(StyleSheet.flatten(screen.getByTestId('item-number-1').props.style)).toMatchObject({ backgroundColor: colors.neutralBand, height: 24, borderRadius: 6 });
    expect(within(screen.getByTestId('meeting-banner')).getByTestId('icon-warning', { includeHiddenElements: true })).toBeTruthy();
    const fill = (id: number) => StyleSheet.flatten(screen.getByTestId(`item-avatar-${id}`).props.style).backgroundColor;
    expect([fill(1), fill(2)]).toEqual([avatarTint(speakerSeed('Budi'), colors).fill, avatarTint(speakerSeed('Sari'), colors).fill]);
    expect(fill(1)).not.toBe(fill(2));
    expect(screen.getByTestId('item-quote-1')).toBeTruthy();
    expect(screen.queryByTestId('item-quote-2')).toBeNull();
    const rules = screen.getAllByTestId('item-rule');
    expect(rules).toHaveLength(1);
    const box = measureRendered(view.toJSON(), 412);
    expect(box['item-2'].height).toBe(12 + 24 + 8 + 24 + 12);
  });
});
