import { render, screen } from '@testing-library/react-native';
import { StyleSheet, Text } from 'react-native';
import { colorsFor } from '../src/theme/tokens';

jest.mock('../src/theme/reduceMotion', () => ({ useReduceMotion: () => true }));
jest.mock('expo-sqlite/kv-store', () => ({ __esModule: true, default: { getItemSync: () => null, setItemSync: () => undefined, removeItemSync: () => undefined } }));
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
jest.mock('react-native-keyboard-controller', () => ({ useKeyboardState: (pick: (state: { isVisible: boolean; height: number }) => unknown) => pick({ isVisible: false, height: 0 }) }));
jest.mock('react-native-worklets', () => ({ scheduleOnRN: (fn: (...args: unknown[]) => void, ...args: unknown[]) => fn(...args) }));
jest.mock('react-native-reanimated', () => {
  const { View } = require('react-native');
  const chain = (): unknown => new Proxy(() => undefined, { get: () => chain(), apply: () => chain() });
  return { __esModule: true, default: { View }, Easing: chain(), useReducedMotion: () => true, useSharedValue: (value: unknown) => ({ get: () => value, set: () => undefined, value }), useAnimatedStyle: (style: () => object) => style(), withTiming: (value: unknown) => value, withSpring: (value: unknown) => value };
});

require('../src/i18n');
const { Sheet } = require('../src/ui/Sheet') as typeof import('../src/ui/Sheet');

describe('Bottom sheet as the design draws it', () => {
  it('opens with a 36 x 4 line handle 10 dp from the top, a 22/28 title and a 48 dp close button', async () => {
    await render(
      <Sheet title="Tugas baru" onClose={() => undefined} testID="probe">
        <Text>body</Text>
      </Sheet>,
    );
    expect(StyleSheet.flatten(screen.getByTestId('probe').props.style)).toMatchObject({ paddingTop: 10 });
    expect(StyleSheet.flatten(screen.getByTestId('probe-handle').props.style)).toMatchObject({ width: 36, height: 4, borderRadius: 2, backgroundColor: colorsFor('light').line, marginBottom: 14 });
    expect(StyleSheet.flatten(screen.getByTestId('probe-title').props.style)).toMatchObject({ fontSize: 22, lineHeight: 28 });
    expect(StyleSheet.flatten(screen.getByTestId('probe-close').props.style)).toMatchObject({ width: 48, height: 48 });
  });
});
