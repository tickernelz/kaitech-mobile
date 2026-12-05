import { render, screen, within } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { colorsFor } from '../src/theme/tokens';

jest.mock('../src/theme/reduceMotion', () => ({ useReduceMotion: () => true }));
jest.mock('expo-sqlite/kv-store', () => ({ __esModule: true, default: { getItemSync: () => null, setItemSync: () => undefined, removeItemSync: () => undefined } }));
jest.mock('react-native-worklets', () => ({ scheduleOnRN: (fn: (...args: unknown[]) => void, ...args: unknown[]) => fn(...args) }));
jest.mock('react-native-reanimated', () => {
  const { View } = require('react-native');
  const chain = (): unknown => new Proxy(() => undefined, { get: () => chain(), apply: () => chain() });
  return { __esModule: true, default: { View }, Easing: chain(), useReducedMotion: () => true, useSharedValue: (value: unknown) => ({ get: () => value, set: () => undefined, value }), useAnimatedStyle: (style: () => object) => style(), withTiming: (value: unknown) => value, withSpring: (value: unknown) => value };
});

require('../src/i18n');
const { ConnectionBanner } = require('../src/ui/Banner') as typeof import('../src/ui/Banner');

describe('Connection banner as the design draws the offline state (Beranda · Luring)', () => {
  it('shows offline as a neutralBand note with the wifi-off icon, 10/12 padding, 10 dp gap and the icon at the top', async () => {
    await render(<ConnectionBanner notice="offline" onRetry={() => undefined} parentGap={12} testID="home-connection" />);
    const colors = colorsFor('light');
    const banner = screen.getByTestId('home-connection-offline');
    expect(StyleSheet.flatten(banner.props.style)).toMatchObject({ backgroundColor: colors.neutralBand, paddingVertical: 10, paddingHorizontal: 12, gap: 10, borderRadius: 10, alignItems: 'flex-start' });
    expect(within(banner).getByTestId('icon-wifiOff', { includeHiddenElements: true })).toBeTruthy();
  });

  it('keeps a failed refresh as a warn note with its retry action, centred on the action', async () => {
    await render(<ConnectionBanner notice="failed" onRetry={() => undefined} parentGap={12} testID="home-connection" />);
    const banner = screen.getByTestId('home-connection-failed');
    expect(StyleSheet.flatten(banner.props.style)).toMatchObject({ backgroundColor: colorsFor('light').warnBand, alignItems: 'center' });
    expect(screen.getByTestId('home-connection-retry')).toBeTruthy();
  });
});
