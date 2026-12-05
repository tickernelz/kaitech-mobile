import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

jest.mock('react-native-reanimated', () => {
  const { View } = require('react-native');
  const chain = (): unknown => new Proxy(() => undefined, { get: () => chain(), apply: () => chain() });
  return {
    __esModule: true,
    default: { View },
    Easing: chain(),
    useReducedMotion: () => true,
    useSharedValue: (value: unknown) => ({ get: () => value, set: () => undefined }),
    useAnimatedStyle: (style: () => object) => style(),
    withTiming: (value: unknown) => value,
  };
});
jest.mock('react-native-keyboard-controller', () => require('react-native-keyboard-controller/jest'));
jest.mock('expo-sqlite/kv-store', () => ({ getItemSync: () => null, setItemSync: () => undefined, removeItemSync: () => undefined }));

require('../src/i18n');
const { Sheet } = require('../src/ui/Sheet') as typeof import('../src/ui/Sheet');
const { ActionSheet } = require('../src/ui/ActionSheet') as typeof import('../src/ui/ActionSheet');
const { FormSheet } = require('../src/ui/FormSheet') as typeof import('../src/ui/FormSheet');
const { badgeText } = require('../src/layout/tabs') as typeof import('../src/layout/tabs');

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } };
const framed = (node: React.ReactNode) => <SafeAreaProvider initialMetrics={metrics}>{node}</SafeAreaProvider>;

describe('Activity tab badge', () => {
  it.each([
    [0, undefined],
    [-1, undefined],
    [7, '7'],
    [99, '99'],
    [100, '99+'],
  ])('%p pending shows %p', (count, text) => {
    expect(badgeText({ count, more: false })).toBe(text);
  });

  it('says a count is at least that many when the server has more pages', () => {
    expect(badgeText({ count: 50, more: true })).toBe('50+');
    expect(badgeText({ count: 120, more: true })).toBe('99+');
    expect(badgeText({ count: 0, more: true })).toBeUndefined();
  });
});

describe('sheets', () => {
  it('draw the Kaitech sheet over its backdrop and close at once', async () => {
    const onClose = jest.fn();
    await render(framed(<Sheet title="Share" onClose={onClose} testID="share"><Text>Body</Text></Sheet>));
    expect(screen.getByTestId('share-backdrop')).toBeTruthy();
    await act(async () => fireEvent.press(screen.getByTestId('share-close')));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('run a chosen action at once', async () => {
    const run = jest.fn();
    const onClose = jest.fn();
    await render(framed(<ActionSheet title="Room 4" actions={[{ key: 'rename', icon: 'edit', label: 'Rename', onPress: run }]} onClose={onClose} />));
    await act(async () => fireEvent.press(screen.getByTestId('row-action-rename')));
    expect(run).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('keep FormSheet open with the error when saving fails, and close it after a save', async () => {
    const onClose = jest.fn();
    const onSubmit = jest.fn().mockResolvedValueOnce('Name is taken').mockResolvedValueOnce(null);
    await render(
      framed(<FormSheet title="Rename" fields={[{ key: 'name', label: 'Name', initial: 'Room' }]} submit="Save" onSubmit={onSubmit} onClose={onClose} testID="rename" />),
    );
    await act(async () => fireEvent.press(screen.getByTestId('rename-submit')));
    expect(screen.getByTestId('rename-error')).toHaveTextContent('Name is taken');
    expect(onClose).not.toHaveBeenCalled();
    await act(async () => fireEvent.press(screen.getByTestId('rename-submit')));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
