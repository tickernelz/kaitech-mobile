import { act, fireEvent, render, screen } from '@testing-library/react-native';

const mockAccount = { id: 'u1_a', origin: 'https://lab0.test', db: 'lab0', userId: 1, partnerId: 3, name: 'Saya', login: 'saya@example.com' };
let mockAppearance: { theme: 'system'; background: { kind: string; value?: string }; conversations: Record<string, { kind: string; value?: string }> };
let mockParams: { channel?: string } = {};
const mockChange = jest.fn(async () => null);

jest.mock('expo-sqlite/kv-store', () => ({ __esModule: true, default: { getItemSync: () => null, setItemSync: () => undefined, removeItemSync: () => undefined } }));
jest.mock('expo-router', () => ({ useLocalSearchParams: () => mockParams }));
jest.mock('../src/auth/session', () => ({ useSession: () => ({ active: mockAccount }), onAccountForgotten: () => undefined, accountKnown: () => true }));
jest.mock('../src/features/appearance/appearance', () => ({
  ...jest.requireActual('../src/features/appearance/appearance'),
  useChatAppearance: () => mockAppearance,
  changeAppearance: (...args: unknown[]) => mockChange(...(args as [])),
}));
jest.mock('../src/features/appearance/devicePhoto', () => ({ useDevicePhoto: () => null, useDim: () => 0, setDim: jest.fn(), pickDevicePhoto: jest.fn() }));
jest.mock('../src/features/appearance/ChatBackground', () => ({ BackgroundPaint: () => null }));
jest.mock('../src/features/appearance/wallpapers', () => {
  const actual = jest.requireActual('../src/features/appearance/wallpapers/presets');
  return { wallpapers: actual.wallpapers, Wallpaper: () => null };
});
jest.mock('../src/ui/Slider', () => ({ Slider: () => null }));
jest.mock('../src/screens/SettingsPage', () => {
  const { View } = require('react-native');
  const { createElement } = require('react');
  return { SettingsPage: ({ children }: { children: unknown }) => createElement(View, null, children) };
});

require('../src/i18n');
const BackgroundSettings = (require('../src/app/settings/background') as typeof import('../src/app/settings/background')).default;

async function show() {
  await render(<BackgroundSettings />);
  await act(async () => fireEvent(screen.getByTestId('background-grid'), 'layout', { nativeEvent: { layout: { width: 360 } } }));
}

const selected = (testID: string) => screen.getByTestId(testID).props.accessibilityState.selected;

beforeEach(() => {
  mockChange.mockClear();
  mockParams = {};
  mockAppearance = { theme: 'system', background: { kind: 'default' }, conversations: {} };
});

describe('Plain chat background tile', () => {
  it('is the selected tile for the default background, and the Lab0 doodle is not', async () => {
    await show();
    expect(selected('background-plain')).toBe(true);
    expect(selected('background-preset-doodle')).toBe(false);
  });

  it('brings every chat back to the plain default after a wallpaper was picked', async () => {
    mockAppearance = { theme: 'system', background: { kind: 'preset', value: 'dusk' }, conversations: {} };
    await show();
    expect(selected('background-plain')).toBe(false);
    await act(async () => fireEvent.press(screen.getByTestId('background-plain')));
    expect(mockChange).toHaveBeenCalledWith(mockAccount, { background: { kind: 'default' } });
  });

  it('keeps Plain for one chat apart from following all chats', async () => {
    mockParams = { channel: '12' };
    mockAppearance = { theme: 'system', background: { kind: 'preset', value: 'dusk' }, conversations: {} };
    await show();
    expect(selected('background-follow')).toBe(true);
    expect(selected('background-plain')).toBe(false);
    await act(async () => fireEvent.press(screen.getByTestId('background-plain')));
    expect(mockChange).toHaveBeenLastCalledWith(mockAccount, { conversations: { '12': { kind: 'default' } } });
    await act(async () => fireEvent.press(screen.getByTestId('background-follow')));
    expect(mockChange).toHaveBeenLastCalledWith(mockAccount, { conversations: { '12': null } });
  });
});
