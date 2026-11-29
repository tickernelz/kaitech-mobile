import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { ThreadActionsSheet } from '../src/features/chat/ui/thread/ThreadActionsSheet';
import { noFeatures } from '../src/features/chat/features';
import '../src/i18n';

jest.mock('react-native-reanimated', () => {
  const { View } = jest.requireActual('react-native');
  const chain = (): unknown => new Proxy(() => undefined, { get: () => chain(), apply: () => chain() });
  const known = {
    __esModule: true,
    default: { View, createAnimatedComponent: (component: unknown) => component },
    useReducedMotion: () => true,
    useSharedValue: (value: unknown) => ({ get: () => value, set: () => undefined }),
    useAnimatedStyle: (style: () => object) => style(),
    withTiming: (value: unknown) => value,
    withSpring: (value: unknown) => value,
  };
  return new Proxy(known, { get: (target, key) => (key in target ? target[key as keyof typeof target] : chain()) });
});
jest.mock('react-native-worklets', () => ({ scheduleOnRN: (fn: (...args: unknown[]) => void, ...args: unknown[]) => fn(...args) }));
jest.mock('expo-sqlite/kv-store', () => ({ getItemSync: () => null, setItemSync: jest.fn(), removeItemSync: jest.fn() }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('react-native-keyboard-controller', () => ({ useKeyboardState: (pick: (state: { isVisible: boolean; height: number }) => unknown) => pick({ isVisible: false, height: 0 }) }));
jest.mock('../src/auth/useAccess', () => ({ useCan: () => true }));
jest.mock('../src/features/chat/ui/useOpenAttachment', () => ({ useOpenAttachment: () => ({ open: jest.fn() }) }));
jest.mock('../src/features/chat/threadActions', () => ({
  channelFiles: () => Promise.resolve({ ok: true, value: [] }),
  pinnedMessages: () => Promise.resolve({ ok: true, value: [] }),
  searchMessages: () => Promise.resolve({ ok: true, value: [] }),
}));

async function openFiles(onClose = jest.fn()) {
  await render(
    <ThreadActionsSheet
      channelId={7}
      type="channel"
      name="General"
      info={null}
      features={noFeatures}
      myUserId={1}
      muted={false}
      threads={[]}
      onClose={onClose}
      onNotify={jest.fn()}
      onMarkRead={jest.fn()}
      onJump={jest.fn()}
      onOpenChannel={jest.fn()}
      onTakeBack={jest.fn()}
      onNotice={jest.fn()}
      onLeft={jest.fn()}
    />,
  );
  await fireEvent.press(screen.getByTestId('thread-action-files'));
  await screen.findByTestId('files-sheet');
  return onClose;
}

describe('thread actions back', () => {
  it('returns from a sub-panel to the menu on Android back', async () => {
    const onClose = await openFiles();
    await act(async () => screen.getByTestId('files-sheet-modal').props.onRequestClose());
    expect(screen.getByTestId('thread-actions')).toBeTruthy();
    expect(screen.queryByTestId('files-sheet')).toBeNull();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('returns to the menu from the header back button', async () => {
    const onClose = await openFiles();
    await fireEvent.press(screen.getByTestId('files-sheet-back'));
    expect(screen.getByTestId('thread-actions')).toBeTruthy();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('still closes everything from the close button', async () => {
    const onClose = await openFiles();
    await fireEvent.press(screen.getByTestId('files-sheet-close'));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('closes the whole menu on back from the menu itself', async () => {
    const onClose = jest.fn();
    await openFiles(onClose);
    await fireEvent.press(screen.getByTestId('files-sheet-back'));
    await act(async () => screen.getByTestId('thread-actions-modal').props.onRequestClose());
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
