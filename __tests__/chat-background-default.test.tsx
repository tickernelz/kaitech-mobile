jest.mock('expo-sqlite/kv-store', () => ({ __esModule: true, default: { getItemSync: () => null, setItemSync: () => undefined } }));
jest.mock('expo-file-system', () => ({ Directory: jest.fn(), File: jest.fn(), Paths: {} }));
jest.mock('expo-image-picker', () => ({ launchImageLibraryAsync: jest.fn() }));
jest.mock('react-native-svg', () => ({ __esModule: true, default: () => null, Svg: () => null, Rect: () => null, Defs: () => null, Pattern: () => null, LinearGradient: () => null, Stop: () => null, Path: () => null, G: () => null }));
import { render, screen } from '@testing-library/react-native';
import { BackgroundPaint } from '../src/features/appearance/ChatBackground';

describe('chat background', () => {
  it('paints nothing over the canvas by default, as the Chat · Grup frame fills Isi with canvas', async () => {
    await render(<BackgroundPaint background={{ kind: 'default' }} scope="all" accountId="a" />);
    expect(screen.queryByTestId(/^wallpaper-/)).toBeNull();
  });

  it('still paints a wallpaper the user picked', async () => {
    await render(<BackgroundPaint background={{ kind: 'preset', value: 'dusk' }} scope="all" accountId="a" />);
    expect(screen.getByTestId('wallpaper-dusk')).toBeTruthy();
  });
});
