import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { colorsFor } from '../src/theme/tokens';

jest.mock('../src/theme/reduceMotion', () => ({ useReduceMotion: () => true }));
jest.mock('expo-sqlite/kv-store', () => ({ __esModule: true, default: { getItemSync: () => null, setItemSync: () => undefined, removeItemSync: () => undefined } }));
const mockPush = jest.fn();
let mockParams: Record<string, string> = {};
let mockMeetings: unknown[] = [];
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush, back: jest.fn(), canGoBack: () => true, replace: jest.fn() }), useLocalSearchParams: () => mockParams }));
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
jest.mock('react-native-keyboard-controller', () => {
  const { View } = require('react-native');
  return { KeyboardAvoidingView: View };
});
jest.mock('react-native-worklets', () => ({ scheduleOnRN: (fn: (...args: unknown[]) => void, ...args: unknown[]) => fn(...args) }));
jest.mock('react-native-reanimated', () => {
  const { View } = require('react-native');
  const chain = (): unknown => new Proxy(() => undefined, { get: () => chain(), apply: () => chain() });
  return { __esModule: true, default: { View }, Easing: chain(), useReducedMotion: () => true, useSharedValue: (value: unknown) => ({ get: () => value, set: () => undefined, value }), useAnimatedStyle: (style: () => object) => style(), withTiming: (value: unknown) => value, withSpring: (value: unknown) => value };
});
jest.mock('expo-crypto', () => ({ randomUUID: () => 'u' }));
jest.mock('expo-document-picker', () => ({ getDocumentAsync: jest.fn() }));
jest.mock('../src/auth/session', () => ({ useSession: () => ({ active: { id: 'u1_a' } }), onAccountForgotten: () => () => undefined }));
jest.mock('../src/features/discovery/Home', () => ({ useCurrentProgramme: () => ({ list: [], current: { id: 1, name: 'Gudang Contoh' } }) }));
jest.mock('../src/api/resource', () => ({ useResource: () => ({ data: { meetings: mockMeetings }, loading: false, error: undefined, refresh: jest.fn() }), invalidate: jest.fn() }));
jest.mock('../src/features/mom/api', () => ({ uploadOptions: jest.fn() }));
jest.mock('../src/features/mom/recorder', () => ({ start: jest.fn() }));
jest.mock('../src/features/mom/records', () => ({ importLark: jest.fn() }));
jest.mock('../src/features/mom/uploads', () => ({ adoptPicked: jest.fn(), enqueue: jest.fn() }));

require('../src/i18n');
const { SetupScreen } = require('../src/features/mom/SetupScreen') as typeof import('../src/features/mom/SetupScreen');

describe('MoM setup fields as the design draws them (Unggah rekaman sheet)', () => {
  it('draws the programme as a 60 dp field with its label inside and opens the picker', async () => {
    await render(<SetupScreen />);
    const colors = colorsFor('light');
    const field = screen.getByTestId('setup-programme');
    expect(StyleSheet.flatten(field.props.style)).toMatchObject({ minHeight: 60, paddingLeft: 14, paddingRight: 12, borderRadius: 10, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface });
    expect(screen.getByText('Gudang Contoh')).toBeTruthy();
    await act(async () => fireEvent.press(field));
    expect(mockPush).toHaveBeenCalledWith('/program/pick');
  });

  it('draws consent as a plain row with a 15/21 title and a switch, without a card', async () => {
    await render(<SetupScreen />);
    const row = screen.getByTestId('setup-consent');
    const style = StyleSheet.flatten(row.props.style);
    expect(style.borderWidth).toBeUndefined();
    expect(style.padding).toBeUndefined();
    expect(style.minHeight).toBe(48);
    expect(StyleSheet.flatten(screen.getByText('Everyone in the meeting agreed to be recorded').props.style)).toMatchObject({ fontSize: 15, lineHeight: 21 });
  });

  it('opens on the meeting the calendar asked to record', async () => {
    mockParams = { meeting: '31' };
    mockMeetings = [{ id: 30, name: 'Kickoff', held_on: '2026-12-01', signed: false, consent: false }, { id: 31, name: 'Rapat Gap Sales', held_on: '2026-12-07', signed: false, consent: true }];
    await render(<SetupScreen />);
    expect(screen.getByTestId('setup-meeting-31').props.accessibilityState).toMatchObject({ selected: true });
    expect(screen.getByTestId('setup-meeting-30').props.accessibilityState).toMatchObject({ selected: false });
    mockParams = {};
    mockMeetings = [];
  });

  it('stays on a new meeting when the asked one is already signed', async () => {
    mockParams = { meeting: '31' };
    mockMeetings = [{ id: 31, name: 'Rapat Gap Sales', held_on: '2026-12-07', signed: true, consent: true }];
    await render(<SetupScreen />);
    expect(screen.queryByTestId('setup-meeting-31')).toBeNull();
    expect(screen.getByTestId('setup-name')).toBeTruthy();
    mockParams = {};
    mockMeetings = [];
  });
});
