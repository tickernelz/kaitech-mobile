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

jest.mock('../src/auth/session', () => ({ getSession: () => ({ activeId: 'a' }), onAccountForgotten: () => undefined }));
jest.mock('../src/features/chat/ui/useCookie', () => ({ useCookie: () => undefined }));

require('../src/i18n');
const { Sheet } = require('../src/ui/Sheet') as typeof import('../src/ui/Sheet');
const { ActionSheet } = require('../src/ui/ActionSheet') as typeof import('../src/ui/ActionSheet');
const { FormSheet } = require('../src/ui/FormSheet') as typeof import('../src/ui/FormSheet');
const { MessageActions } = require('../src/features/chat/ui/MessageActions') as typeof import('../src/features/chat/ui/MessageActions');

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

describe('Message actions as the Chat · Aksi pesan frame draws them', () => {
  it('quotes the message in inkSoft, spaces blocks 14 dp apart and lists 48 dp action rows with 22 dp icons and 15/22 labels', async () => {
    const message = { id: 1, channelId: 1, authorId: 2, author: 'Budi Santoso', body: 'Stok gudang A masih selisih 12 unit', date: 0, type: 'comment', attachments: [], parentId: null, reactions: [] } as unknown as import('../src/features/chat/types').Message;
    await render(<MessageActions message={message} mine readers={6} options={{ reply: true, forward: true, copy: true, task: true, pin: true, readers: true, delete: true }} onClose={close} onReact={close} onAction={close} />);
    const quote = screen.getByTestId('message-actions-said');
    expect(StyleSheet.flatten(quote.props.style)).toMatchObject({ gap: 10 });
    expect(StyleSheet.flatten(screen.getByText('Stok gudang A masih selisih 12 unit').props.style)).toMatchObject({ color: colorsFor('light').inkSoft });
    expect(StyleSheet.flatten(screen.getByTestId('action-reply').props.style)).toMatchObject({ borderRadius: 10, backgroundColor: colorsFor('light').surface2 });
    expect(StyleSheet.flatten(screen.getByTestId('action-task').props.style)).toMatchObject({ minHeight: 48, gap: 14, paddingVertical: 8 });
    expect(StyleSheet.flatten(screen.getByText('Pin').props.style)).toMatchObject({ fontSize: 15, lineHeight: 22, fontWeight: '500' });
    expect(StyleSheet.flatten(screen.getByTestId('message-actions-body').props.contentContainerStyle)).toMatchObject({ gap: 14 });
  });
});
