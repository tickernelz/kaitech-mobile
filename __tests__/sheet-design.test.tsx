import { render, screen } from '@testing-library/react-native';
import { StyleSheet, Text } from 'react-native';
import { colorsFor } from '../src/theme/tokens';

jest.mock('../src/theme/reduceMotion', () => ({ useReduceMotion: () => true }));
jest.mock('expo-sqlite/kv-store', () => ({ __esModule: true, default: { getItemSync: () => null, setItemSync: () => undefined, removeItemSync: () => undefined } }));
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
jest.mock('react-native-keyboard-controller', () => ({ KeyboardAvoidingView: require('react-native').View, useKeyboardState: (pick: (state: { isVisible: boolean; height: number }) => unknown) => pick({ isVisible: false, height: 0 }) }));
jest.mock('react-native-worklets', () => ({ scheduleOnRN: (fn: (...args: unknown[]) => void, ...args: unknown[]) => fn(...args) }));
jest.mock('react-native-reanimated', () => {
  const { View } = require('react-native');
  const chain = (): unknown => new Proxy(() => undefined, { get: () => chain(), apply: () => chain() });
  return { __esModule: true, default: { View }, Easing: chain(), useReducedMotion: () => true, useSharedValue: (value: unknown) => ({ get: () => value, set: () => undefined, value }), useAnimatedStyle: (style: () => object) => style(), withTiming: (value: unknown) => value, withSpring: (value: unknown) => value };
});

require('../src/i18n');
const { Sheet } = require('../src/ui/Sheet') as typeof import('../src/ui/Sheet');
const { ActionSheet } = require('../src/ui/ActionSheet') as typeof import('../src/ui/ActionSheet');
const { FormSheet } = require('../src/ui/FormSheet') as typeof import('../src/ui/FormSheet');

const close = () => undefined;

describe('Bottom sheet as the design draws it', () => {
  it.each([
    [
      'Sheet',
      'probe',
      () => (
        <Sheet title="Tugas baru" onClose={close} testID="probe">
          <Text>body</Text>
        </Sheet>
      ),
    ],
    ['ActionSheet', 'row-sheet', () => <ActionSheet title="Tim Gudang" actions={[{ key: 'pin', icon: 'pin', label: 'Sematkan' }]} onClose={close} />],
    ['FormSheet', 'rename', () => <FormSheet title="Ganti nama" fields={[{ key: 'name', label: 'Nama' }]} submit="Simpan" onSubmit={async () => null} onClose={close} testID="rename" />],
  ])('%s opens with a 36 x 4 line handle 10 dp from the top and 14 dp above the title, a 22/28 title and a 48 dp close button', async (_name, id, sheet) => {
    await render(sheet());
    const container = StyleSheet.flatten(screen.getByTestId(id).props.style);
    const handle = StyleSheet.flatten(screen.getByTestId(`${id}-handle`).props.style);
    expect(container).toMatchObject({ paddingTop: 10 });
    expect(handle).toMatchObject({ width: 36, height: 4, borderRadius: 2, backgroundColor: colorsFor('light').line });
    expect(Number(handle.marginBottom) + Number(container.gap ?? 0)).toBe(14);
    expect(StyleSheet.flatten(screen.getByTestId(`${id}-title`).props.style)).toMatchObject({ fontSize: 22, lineHeight: 28 });
    expect(StyleSheet.flatten(screen.getByTestId(`${id}-close`).props.style)).toMatchObject({ width: 48, height: 48 });
  });
});
