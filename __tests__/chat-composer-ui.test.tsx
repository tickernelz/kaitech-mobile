import { createElement, createRef } from 'react';
import { AccessibilityInfo, BackHandler, Platform, StyleSheet, View } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import '../src/i18n';
import { NavigationContext } from 'expo-router/build/react-navigation/core/NavigationContext';

const mockSend = jest.fn(async () => 'key');
const mockSendFeel = jest.fn();
jest.mock('../src/theme/reduceMotion', () => ({ useReduceMotion: () => true }));
jest.mock('../src/ui/haptic', () => ({ haptic: { send: () => mockSendFeel(), tick: () => undefined } }));
const mockSendVoice = jest.fn();
const mockDiscard = jest.fn();
const mockStartLocked = jest.fn();
const mockKeyboard = { isVisible: false, height: 0 };
let mockVoiceState: { phase: string; locked?: boolean; reason?: string | null } = { phase: 'idle' };
let mockFeatures: Record<string, unknown> = { on: [], isAdmin: false, urgentLeft: null };
let mockInsetBottom = 0;

jest.mock('react-native-reanimated', () => {
  const { View } = jest.requireActual('react-native');
  const chain = (): unknown => new Proxy(() => undefined, { get: () => chain(), apply: () => chain() });
  return {
    __esModule: true,
    default: { View },
    Easing: chain(),
    FadeIn: chain(),
    FadeOut: chain(),
    withRepeat: (value: unknown) => value,
    withSequence: (...values: unknown[]) => values[values.length - 1],
    withDelay: (_delay: number, value: unknown) => value,
    interpolate: (value: number, input: number[], output: number[]) => output[0] + ((value - input[0]) / (input[1] - input[0])) * (output[1] - output[0]),
    useReducedMotion: () => true,
    useSharedValue: (value: unknown) => {
      const { useRef } = jest.requireActual('react');
      const ref = useRef(null);
      if (!ref.current) {
        let current = value;
        ref.current = { get: () => current, set: (next: unknown) => (current = next) };
      }
      return ref.current;
    },
    useAnimatedStyle: (style: () => object) => style(),
    withTiming: (value: unknown) => value,
  };
});
jest.mock('react-native-worklets', () => ({ scheduleOnRN: (fn: (...args: unknown[]) => void, ...args: unknown[]) => fn(...args) }));
jest.mock('react-native-keyboard-controller', () => ({
  KeyboardController: { dismiss: jest.fn(async () => undefined) },
  useKeyboardState: (select: (state: { isVisible: boolean; height: number }) => unknown) => select(mockKeyboard),
  useReanimatedKeyboardAnimation: () => ({ height: { get: () => 0 }, progress: { get: () => 0 } }),
}));
jest.mock('expo-sqlite/kv-store', () => ({ getItemSync: () => null, setItemSync: jest.fn(), removeItemSync: jest.fn() }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: mockInsetBottom, left: 0, right: 0 }) }));
const mockRequestCamera = jest.fn(async () => ({ granted: false, canAskAgain: true }));
jest.mock('expo-image-picker', () => ({
  getCameraPermissionsAsync: jest.fn(async () => ({ granted: false, canAskAgain: true })),
  requestCameraPermissionsAsync: () => mockRequestCamera(),
  launchCameraAsync: jest.fn(),
  launchImageLibraryAsync: jest.fn(),
}));
const mockDocuments = jest.fn(async (_options: unknown) => ({ canceled: true, assets: [] }));
jest.mock('expo-document-picker', () => ({ getDocumentAsync: (options: unknown) => mockDocuments(options) }));
jest.mock('../src/api/odoo', () => ({ route: jest.fn(), rpc: jest.fn(), ApiError: class extends Error {}, onSessionOpened: jest.fn() }));
let mockActive: unknown = null;
jest.mock('../src/auth/session', () => ({ onAccountForgotten: jest.fn(), useSession: () => ({ active: mockActive }) }));
const mockFindDocuments = jest.fn(async () => [{ id: 9, name: 'Stock policy', programme: 'Gudang Contoh' }]);
jest.mock('../src/features/reader/documents', () => ({
  ...jest.requireActual('../src/features/reader/documents'),
  findDocuments: (...args: unknown[]) => mockFindDocuments(...(args as [])),
}));
jest.mock('../src/features/chat/chat', () => ({
  chatClient: () => null,
  notifyTyping: jest.fn(),
  send: (...args: unknown[]) => mockSend(...(args as [])),
  useChat: (select: (state: unknown) => unknown) => select({ features: mockFeatures, origin: 'https://lab0.test' }),
}));
jest.mock('../src/features/chat/drafts', () => ({ readDraft: () => ({ text: '', mentions: [], parentId: null }), writeDraft: jest.fn(), clearDraft: jest.fn() }));
jest.mock('../src/features/chat/push', () => ({ askForPushOnce: jest.fn() }));
jest.mock('../src/features/chat/limits', () => ({ useUploadLimit: () => null }));
jest.mock('../src/features/chat/files', () => ({ dropFile: jest.fn(), stageFile: jest.fn() }));
jest.mock('../src/features/chat/ui/composer/useVoiceRecorder', () => {
  const { ClockStore } = jest.requireActual('../src/features/chat/voice/clock');
  const clock = new ClockStore();
  const value = (initial: number) => ({ get: () => initial, set: () => undefined });
  return {
    useVoiceRecorder: () => ({
      state: mockVoiceState,
      clock,
      dx: value(0),
      dy: value(0),
      level: value(0),
      hint: false,
      draftUri: null,
      hold: {},
      startLocked: mockStartLocked,
      pause: jest.fn(),
      resume: jest.fn(),
      send: mockSendVoice,
      discard: mockDiscard,
    }),
  };
});
jest.mock('../src/features/chat/voicePlayer', () => ({ useVoice: () => ({ id: null, playing: false, position: 0, duration: 0, rate: 1, loading: false }), toggleVoice: jest.fn(), seekVoice: jest.fn(), stopVoice: jest.fn() }));
jest.mock('../src/features/chat/ui/useVoiceHold', () => ({ cancelDistance: 96, useVoiceHold: jest.fn() }));
jest.mock('react-native-svg', () => ({ __esModule: true, default: () => null, Path: () => null }));
jest.mock('../src/features/call/call', () => ({ callState: () => ({ phase: 'idle' }), subscribeCall: () => () => undefined }));
jest.mock('../src/features/call/ui/useAutoHide', () => ({ useScreenReader: () => false }));
let mockPanelMounts = 0;
jest.mock('../src/features/chat/ui/composer/Panel', () => ({
  ComposerPanel: () => {
    const { useEffect } = jest.requireActual('react');
    useEffect(() => {
      mockPanelMounts += 1;
    }, []);
    return null;
  },
}));
jest.mock('../src/features/chat/ui/composer/LocationPicker', () => ({ LocationPicker: () => null }));

const { Composer } = require('../src/features/chat/ui/Composer') as typeof import('../src/features/chat/ui/Composer');
const { DialogLayer } = require('../src/ui/Dialog') as typeof import('../src/ui/Dialog');
const { pill } = require('../src/ui/pill') as typeof import('../src/ui/pill');
const { colorsFor } = require('../src/theme/tokens') as typeof import('../src/theme/tokens');
const { measureRendered } = require('./fixtures/measure') as typeof import('./fixtures/measure');

const hidden = { includeHiddenElements: true };

async function show() {
  await render(createElement(View, null, createElement(Composer, { accountId: 'a', channelId: 12, messages: [], onSent: jest.fn() }), createElement(DialogLayer, { root: true })));
}

async function openPanel() {
  await fireEvent.press(screen.getByTestId('composer-panel-toggle'));
}

function visible(testID: string): boolean {
  const node = screen.getByTestId(testID, hidden);
  let current: typeof node | null = node;
  while (current) {
    if (current.props.importantForAccessibility === 'no-hide-descendants' || current.props.pointerEvents === 'none') return false;
    current = current.parent;
  }
  return true;
}

beforeEach(() => {
  mockFeatures = { on: [], isAdmin: false, urgentLeft: null };
  mockVoiceState = { phase: 'idle' };
  mockKeyboard.isVisible = false;
  mockKeyboard.height = 0;
  mockSend.mockClear();
  mockInsetBottom = 0;
  mockSendFeel.mockClear();
});

describe('adaptive composer', () => {
  it('shows the mic and the camera on an empty field, send without the camera while typing, and both again when cleared', async () => {
    await show();
    const input = screen.getByTestId('composer-input');
    expect(visible('composer-mic')).toBe(true);
    expect(visible('composer-camera')).toBe(true);
    expect(screen.queryByTestId('composer-send', hidden)).not.toBeNull();
    expect(visible('composer-send')).toBe(false);

    await fireEvent.changeText(input, '   ');
    expect(visible('composer-mic')).toBe(true);
    expect(visible('composer-camera')).toBe(false);

    await fireEvent.changeText(input, 'halo');
    expect(visible('composer-send')).toBe(true);
    expect(visible('composer-mic')).toBe(false);
    expect(visible('composer-camera')).toBe(false);

    await fireEvent.changeText(input, '');
    expect(visible('composer-mic')).toBe(true);
    expect(visible('composer-send')).toBe(false);
    expect(visible('composer-camera')).toBe(true);
  });

  it('collapses the hidden camera to the field end padding, so the typed text gets its room', async () => {
    const tree = () => createElement(Composer, { accountId: 'a', channelId: 12, messages: [], onSent: jest.fn() });
    const width = () => StyleSheet.flatten(screen.getByTestId('composer-camera-slot', hidden).props.style).width;
    await render(tree());
    expect(width()).toBe(pill.composer.inside);
    await fireEvent.changeText(screen.getByTestId('composer-input'), 'halo');
    await screen.rerender(tree());
    expect(width()).toBe(pill.composer.end);
    await fireEvent.changeText(screen.getByTestId('composer-input'), '');
    await screen.rerender(tree());
    expect(width()).toBe(pill.composer.inside);
  });

  it('switches to Send when a file is staged with an empty field, and back to the mic when it is removed', async () => {
    const library = jest.requireMock('expo-image-picker').launchImageLibraryAsync as jest.Mock;
    const stage = jest.requireMock('../src/features/chat/files').stageFile as jest.Mock;
    library.mockReset();
    library.mockResolvedValueOnce({ canceled: false, assets: [{ uri: 'content://a.jpg', fileName: 'a.jpg', mimeType: 'image/jpeg', fileSize: 10, type: 'image' }] });
    stage.mockImplementation(async (uri: string) => ({ uri: `file:///staged/${uri.slice(10)}`, size: 10 }));
    await show();
    await act(async () => fireEvent(screen.getByTestId('composer-camera'), 'longPress'));
    await act(async () => undefined);
    expect(visible('composer-send')).toBe(true);
    expect(visible('composer-mic')).toBe(false);
    expect(visible('composer-camera')).toBe(true);
    await fireEvent.press(screen.getByLabelText('Remove a.jpg'));
    expect(visible('composer-mic')).toBe(true);
    expect(visible('composer-send')).toBe(false);
  });

  it('keeps one pill-sized slot for mic and send so the row does not move', async () => {
    await show();
    const slot = screen.getByTestId('composer-send-slot', hidden);
    expect(StyleSheet.flatten(slot.props.style)).toMatchObject({ width: pill.composer.button, height: pill.composer.button });
    await fireEvent.changeText(screen.getByTestId('composer-input'), 'halo');
    expect(StyleSheet.flatten(screen.getByTestId('composer-send-slot', hidden).props.style)).toMatchObject({ width: pill.composer.button, height: pill.composer.button });
  });

  it('sends the typed text and goes back to the microphone', async () => {
    await show();
    await fireEvent.changeText(screen.getByTestId('composer-input'), 'halo');
    await fireEvent.press(screen.getByTestId('composer-send'));
    expect(mockSend).toHaveBeenCalledWith(expect.objectContaining({ channelId: 12, text: 'halo', files: [] }), expect.any(Number));
    expect(mockSendFeel).toHaveBeenCalledTimes(1);
    expect(visible('composer-mic')).toBe(true);
  });

  it('does not vibrate when send has nothing to send', async () => {
    await show();
    await fireEvent.changeText(screen.getByTestId('composer-input'), '   ');
    await fireEvent.press(screen.getByTestId('composer-send', hidden));
    expect(mockSend).not.toHaveBeenCalled();
    expect(mockSendFeel).not.toHaveBeenCalled();
  });

  it('shows the format bar only while text is selected, like WhatsApp', async () => {
    mockKeyboard.isVisible = true;
    await show();
    const input = screen.getByTestId('composer-input');
    await fireEvent(input, 'focus');
    await fireEvent.changeText(input, 'halo dunia');
    await fireEvent(input, 'selectionChange', { nativeEvent: { selection: { start: 10, end: 10 } } });
    expect(screen.queryByTestId('format-bar')).toBeNull();
    await fireEvent(input, 'selectionChange', { nativeEvent: { selection: { start: 0, end: 4 } } });
    expect(screen.getByTestId('format-bar')).toBeTruthy();
    await fireEvent(input, 'selectionChange', { nativeEvent: { selection: { start: 10, end: 10 } } });
    expect(screen.queryByTestId('format-bar')).toBeNull();
  });

  it('explains the camera in the Kaitech card first and stages nothing when the user declines', async () => {
    await show();
    await fireEvent.press(screen.getByTestId('composer-attach'));
    await fireEvent.press(screen.getByTestId('attach-camera'));
    expect(await screen.findByTestId('permission-camera-dialog-title')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('permission-camera-dialog-cancel'));
    expect(mockRequestCamera).not.toHaveBeenCalled();
    expect(screen.queryByTestId('staged-file')).toBeNull();
    expect(visible('composer-mic')).toBe(true);
  });

  it('turns a locked recording into discard, pause and send-voice controls in the same pill-sized row', async () => {
    mockVoiceState = { phase: 'recording', locked: true };
    await show();
    expect(screen.getByTestId('voice-recording-locked')).toBeTruthy();
    expect(screen.queryByTestId('composer-attach')).toBeNull();
    expect(visible('composer-send-voice')).toBe(true);
    expect(visible('composer-mic')).toBe(false);
    await fireEvent.press(screen.getByTestId('voice-discard'));
    expect(mockDiscard).toHaveBeenCalledTimes(1);
    await fireEvent.press(screen.getByTestId('composer-send-voice'));
    expect(mockSendVoice).toHaveBeenCalledTimes(1);
    expect(StyleSheet.flatten(screen.getByTestId('composer-send-slot', hidden).props.style)).toMatchObject({ width: pill.composer.button, height: pill.composer.button });
  });

  it('shows the paused draft with its interruption banner and the send-voice button', async () => {
    mockVoiceState = { phase: 'paused', reason: 'call' };
    await show();
    expect(screen.getByTestId('voice-paused')).toBeTruthy();
    expect(screen.getByTestId('voice-interrupted-call')).toBeTruthy();
    expect(screen.getByTestId('voice-draft-play')).toBeTruthy();
    expect(visible('composer-send-voice')).toBe(true);
  });

  it('opens the attach sheet with gallery, camera, document and audio, and audio picks only audio files', async () => {
    await show();
    await fireEvent.press(screen.getByTestId('composer-attach'));
    for (const source of ['photos', 'camera', 'files', 'audio']) expect(screen.getByTestId(`attach-${source}`)).toBeTruthy();
    expect(screen.getByText('Photos and videos are picked with the system photo picker. Kaitech does not ask for access to your whole gallery.')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('attach-audio'));
    expect(mockDocuments).toHaveBeenCalledWith(expect.objectContaining({ type: 'audio/*', multiple: true }));
    expect(screen.queryByTestId('staged-file')).toBeNull();
  });

  it('on Android, Back closes the attach sheet and TalkBack focus lands on the attach button once it is visible again', async () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    const handlers: (() => boolean)[] = [];
    jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_event, handler) => {
      handlers.push(handler as () => boolean);
      return { remove: () => handlers.splice(handlers.indexOf(handler as () => boolean), 1) };
    });
    const focusedWhileVisible: boolean[] = [];
    const focus = jest.spyOn(AccessibilityInfo, 'sendAccessibilityEvent').mockImplementation(() => {
      focusedWhileVisible.push(visible('composer-attach'));
    });
    try {
      await show();
      focus.mockClear();
      focusedWhileVisible.length = 0;
      await fireEvent.press(screen.getByTestId('composer-attach'));
      expect(screen.getByTestId('attach-photos')).toBeTruthy();
      expect(visible('composer-attach')).toBe(false);
      expect(focus).not.toHaveBeenCalled();
      await act(async () => {
        [...handlers].reverse().some((handler) => handler());
      });
      expect(focus).toHaveBeenCalledTimes(1);
      expect(focus).toHaveBeenCalledWith(expect.objectContaining({ props: expect.objectContaining({ testID: 'composer-attach' }) }), 'focus');
      expect(focusedWhileVisible).toEqual([true]);
    } finally {
      jest.restoreAllMocks();
    }
  });

  it('leaves Back to a screen pushed over the chat while the emoji panel is open, such as chat info', async () => {
    let handlers: (() => boolean)[] = [];
    jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_event, handler) => {
      handlers.push(handler as () => boolean);
      return { remove: () => (handlers = handlers.filter((item) => item !== handler)) };
    });
    const listeners: Record<string, () => void> = {};
    let focused = true;
    const navigation = {
      isFocused: () => focused,
      addListener: (event: string, listener: () => void) => {
        listeners[event] = listener;
        return () => delete listeners[event];
      },
    };
    try {
      await render(createElement(NavigationContext.Provider, { value: navigation as never }, createElement(Composer, { accountId: 'a', channelId: 12, messages: [], onSent: jest.fn() })));
      await openPanel();
      expect(visible('composer-panel-clip')).toBe(true);
      expect(handlers).toHaveLength(1);
      focused = false;
      await act(async () => listeners.blur());
      expect(handlers).toHaveLength(0);
      expect(visible('composer-panel-clip')).toBe(true);
      focused = true;
      await act(async () => listeners.focus());
      expect(handlers).toHaveLength(1);
    } finally {
      jest.restoreAllMocks();
    }
  });

  it('opens emoji, stickers and GIFs from the smiley inside the field, which turns into the keyboard button until the keyboard is back', async () => {
    mockKeyboard.isVisible = true;
    mockKeyboard.height = 320;
    const tree = () => createElement(View, null, createElement(Composer, { accountId: 'a', channelId: 12, messages: [], onSent: jest.fn() }), createElement(DialogLayer, { root: true }));
    await render(tree());
    expect(screen.queryByTestId('composer-keyboard')).toBeNull();
    expect(screen.getByTestId('composer-panel-toggle').props.accessibilityLabel).toBe('Emoji, stickers and GIFs');
    await openPanel();
    mockKeyboard.isVisible = false;
    await screen.rerender(tree());
    expect(visible('composer-panel-clip')).toBe(true);
    expect(screen.queryByTestId('composer-panel-toggle')).toBeNull();
    expect(screen.getByLabelText('Show keyboard')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('composer-keyboard'));
    mockKeyboard.isVisible = true;
    await screen.rerender(tree());
    expect(visible('composer-panel-clip')).toBe(false);
    expect(screen.getByTestId('composer-panel-toggle')).toBeTruthy();
  });

  it('opens send later from a long press on Send when the server offers it, without sending', async () => {
    mockFeatures = { on: ['send_later'], isAdmin: false, urgentLeft: null };
    await show();
    await fireEvent.changeText(screen.getByTestId('composer-input'), 'tomorrow morning');
    await act(async () => fireEvent(screen.getByTestId('composer-send'), 'longPress'));
    expect(screen.getByTestId('later-sheet')).toBeTruthy();
    expect(mockSend).not.toHaveBeenCalled();
  });

  it('keeps a long press on Send inert when the server has no send later', async () => {
    await show();
    await fireEvent.changeText(screen.getByTestId('composer-input'), 'tomorrow morning');
    await act(async () => fireEvent(screen.getByTestId('composer-send'), 'longPress'));
    expect(screen.queryByTestId('later-sheet')).toBeNull();
    expect(mockSend).not.toHaveBeenCalled();
  });

  it('leaves the add sheet without an emoji item, because the smiley in the field opens the panel', async () => {
    await show();
    await fireEvent.press(screen.getByTestId('composer-attach'));
    expect(screen.queryByTestId('attach-panel')).toBeNull();
    for (const tool of ['location', 'poll']) expect(screen.getByTestId(`attach-${tool}`)).toBeTruthy();
  });

  it('offers neither the smiley nor the camera while a message is edited, so no sticker or photo goes out mid-edit', async () => {
    const handle = createRef<import('../src/features/chat/ui/Composer').ComposerHandle>();
    await render(createElement(Composer, { accountId: 'a', channelId: 12, messages: [], onSent: jest.fn(), ref: handle }));
    await act(async () => handle.current?.edit({ id: 5, body: '<p>old</p>', author: 'Me', attachments: [] } as never));
    expect(screen.getByTestId('composer-save-edit')).toBeTruthy();
    expect(screen.queryByTestId('composer-panel-toggle')).toBeNull();
    expect(screen.queryByTestId('composer-camera')).toBeNull();
  });

  it('takes a photo from the camera inside the field after the Kaitech card, and stages nothing when the user declines', async () => {
    await show();
    await fireEvent.press(screen.getByTestId('composer-camera'));
    expect(await screen.findByTestId('permission-camera-dialog-title')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('permission-camera-dialog-cancel'));
    expect(mockRequestCamera).not.toHaveBeenCalled();
    expect(screen.queryByTestId('staged-file')).toBeNull();
    expect(visible('composer-camera')).toBe(true);
  });

  it('opens the gallery when the camera inside the field is held', async () => {
    const library = jest.requireMock('expo-image-picker').launchImageLibraryAsync as jest.Mock;
    library.mockReset();
    library.mockResolvedValueOnce({ canceled: true, assets: [] });
    await show();
    await act(async () => fireEvent(screen.getByTestId('composer-camera'), 'longPress'));
    expect(library).toHaveBeenCalledTimes(1);
    expect(mockRequestCamera).not.toHaveBeenCalled();
    expect(screen.queryByTestId('staged-file')).toBeNull();
  });

  it('opens the gallery when the camera in the add sheet is held, as the camera button in the field did', async () => {
    const library = jest.requireMock('expo-image-picker').launchImageLibraryAsync as jest.Mock;
    library.mockReset();
    library.mockResolvedValueOnce({ canceled: true, assets: [] });
    await show();
    await fireEvent.press(screen.getByTestId('composer-attach'));
    await act(async () => fireEvent(screen.getByTestId('attach-camera'), 'longPress'));
    expect(library).toHaveBeenCalledTimes(1);
    expect(mockRequestCamera).not.toHaveBeenCalled();
  });

  it('opens the panel as tall as the keyboard plus the format bar and composer gap it replaces, so the row does not drop', async () => {
    mockKeyboard.isVisible = true;
    mockKeyboard.height = 320;
    await show();
    await fireEvent(screen.getByTestId('composer-input'), 'focus');
    await fireEvent.changeText(screen.getByTestId('composer-input'), 'halo');
    await fireEvent(screen.getByTestId('composer-input'), 'selectionChange', { nativeEvent: { selection: { start: 0, end: 4 } } });
    const bar = screen.getByTestId('format-bar');
    await fireEvent(bar, 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 300, height: 48.8 } } });
    await openPanel();
    const box = screen.getByTestId('composer-panel-box', hidden);
    expect(StyleSheet.flatten(box.props.style).height).toBeCloseTo(320 + 48.8 + 4 + 8);
  });

  it('opens the panel as tall as the keyboard that was last open, so the row does not drop', async () => {
    mockInsetBottom = 24;
    mockKeyboard.isVisible = true;
    mockKeyboard.height = 320;
    const tree = () => createElement(View, null, createElement(Composer, { accountId: 'a', channelId: 12, messages: [], onSent: jest.fn() }), createElement(DialogLayer, { root: true }));
    await render(tree());
    await fireEvent(screen.getByTestId('composer-input'), 'focus');
    mockKeyboard.isVisible = false;
    mockKeyboard.height = 0;
    await screen.rerender(tree());
    await openPanel();
    expect(StyleSheet.flatten(screen.getByTestId('composer-panel-box', hidden).props.style).height).toBe(320 + 8);
  });

  it('does not count a format bar that is no longer on screen when the panel opens', async () => {
    mockKeyboard.isVisible = true;
    mockKeyboard.height = 320;
    await show();
    await fireEvent(screen.getByTestId('composer-input'), 'focus');
    await fireEvent.changeText(screen.getByTestId('composer-input'), 'halo');
    await fireEvent(screen.getByTestId('composer-input'), 'selectionChange', { nativeEvent: { selection: { start: 0, end: 4 } } });
    await fireEvent(screen.getByTestId('format-bar'), 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 300, height: 48.8 } } });
    await fireEvent(screen.getByTestId('composer-input'), 'selectionChange', { nativeEvent: { selection: { start: 4, end: 4 } } });
    expect(screen.queryByTestId('format-bar')).toBeNull();
    await openPanel();
    expect(StyleSheet.flatten(screen.getByTestId('composer-panel-box', hidden).props.style).height).toBe(320 + 8);
  });

  it('hands the bottom inset to the open panel, which grows by it like a keyboard, instead of leaving a strip under it', async () => {
    mockInsetBottom = 24;
    await show();
    const padding = () => StyleSheet.flatten(screen.getByTestId('composer').props.style).paddingBottom;
    expect(padding()).toBe(24 + 8);
    await openPanel();
    expect(padding()).toBe(0);
    expect(StyleSheet.flatten(screen.getByTestId('composer-panel-box', hidden).props.style).height).toBe(300 + 24 + 8);
  });

  it('opens the panel edge to edge below an 8 dp gap, so it never covers the bottom of the field or the mic', async () => {
    await show();
    await openPanel();
    const style = (testID: string) => StyleSheet.flatten(screen.getByTestId(testID, hidden).props.style);
    const composer = style('composer');
    const clip = style('composer-panel-clip');
    expect(Number(composer.paddingLeft) + Number(clip.marginLeft ?? clip.marginHorizontal)).toBe(0);
    expect(Number(composer.paddingRight) + Number(clip.marginRight ?? clip.marginHorizontal)).toBe(0);
    expect(Number(composer.gap) + Number(clip.marginTop) + Number(style('composer-panel-box').paddingTop)).toBe(8);
    expect((pill.composer.button - pill.composer.height) / 2).toBeLessThan(8);
  });

  it('keeps the closed panel mounted but out of reach, so opening it again does not rebuild the emoji grid', async () => {
    mockPanelMounts = 0;
    await show();
    expect(screen.queryByTestId('composer-panel-clip', hidden)).toBeNull();
    await openPanel();
    expect(visible('composer-panel-clip')).toBe(true);
    mockKeyboard.isVisible = true;
    await screen.rerender(createElement(View, null, createElement(Composer, { accountId: 'a', channelId: 12, messages: [], onSent: jest.fn() }), createElement(DialogLayer, { root: true })));
    await fireEvent(screen.getByTestId('composer-input'), 'focus');
    expect(screen.queryByTestId('composer-keyboard')).toBeNull();
    expect(screen.queryByTestId('composer-panel-box', hidden)).toBeNull();
    expect(visible('composer-panel-clip')).toBe(false);
    mockKeyboard.isVisible = false;
    await screen.rerender(createElement(View, null, createElement(Composer, { accountId: 'a', channelId: 12, messages: [], onSent: jest.fn() }), createElement(DialogLayer, { root: true })));
    await openPanel();
    expect(visible('composer-panel-clip')).toBe(true);
    expect(mockPanelMounts).toBe(1);
  });

  it('closes the panel when the message field is tapped while the emoji search already holds the keyboard', async () => {
    await show();
    await openPanel();
    expect(screen.getByTestId('composer-keyboard')).toBeTruthy();
    mockKeyboard.isVisible = true;
    await screen.rerender(createElement(View, null, createElement(Composer, { accountId: 'a', channelId: 12, messages: [], onSent: jest.fn() }), createElement(DialogLayer, { root: true })));
    expect(screen.getByTestId('composer-keyboard')).toBeTruthy();
    await fireEvent(screen.getByTestId('composer-input'), 'focus');
    expect(screen.queryByTestId('composer-keyboard')).toBeNull();
    expect(screen.getByTestId('composer-attach')).toBeTruthy();
  });
});

describe('composer as the design draws it', () => {
  const touch = 48;
  const element = () => createElement(Composer, { accountId: 'a', channelId: 12, messages: [], onSent: jest.fn() });
  const states = {
    empty: async () => undefined,
    typing: async () => fireEvent.changeText(screen.getByTestId('composer-input'), 'Uji kapsul'),
    panel: async () => openPanel(),
  };
  const cases = ([360, 411, 800] as const).flatMap((width) => (Object.keys(states) as (keyof typeof states)[]).map((state) => [state, width] as const));

  it.each(cases)('%s at %i dp: add outside on the left, a 44 dp field holding the smiley and the camera, and the mic or send circle outside on the right', async (state, width) => {
    await render(element());
    await states[state]();
    await screen.rerender(element());
    const box = measureRendered(screen.toJSON(), width);
    const capsule = box['composer-capsule'];
    const add = box['composer-attach'];
    const slot = box['composer-send-slot'];
    const toggle = box['composer-panel-toggle'] ?? box['composer-keyboard'];
    const camera = box['composer-camera-slot'];
    const input = box['composer-input'];
    const right = (b: { left: number; width: number }) => b.left + b.width;
    const centre = (b: { top: number; height: number }) => b.top + b.height / 2;
    expect(capsule.height).toBe(44);
    expect(right(add) + pill.composer.gap).toBe(capsule.left);
    expect(Math.min(add.width, add.height)).toBeGreaterThanOrEqual(touch);
    expect(centre(add)).toBe(centre(capsule));
    expect(Math.min(slot.width, slot.height)).toBeGreaterThanOrEqual(touch);
    expect(centre(slot)).toBe(centre(capsule));
    expect(slot.left).toBe(right(capsule) + pill.composer.apart);
    expect(right(slot) + pill.composer.end).toBe(width);
    expect(toggle.left).toBe(capsule.left);
    expect(toggle.width + 2 * ((touch - toggle.width) / 2)).toBeGreaterThanOrEqual(touch);
    expect(input.left).toBe(right(toggle));
    expect(right(camera)).toBe(right(capsule));
    expect(camera.width).toBe(state === 'typing' ? pill.composer.end : pill.composer.inside);
    expect(right(input)).toBeLessThanOrEqual(camera.left);
    expect(input.width).toBeGreaterThanOrEqual(width === 360 ? 150 : 200);
  });
});

describe('floating composer', () => {
  const flat = (testID: string) => Object.assign({}, ...[screen.getByTestId(testID, hidden).props.style].flat(3).filter(Boolean));
  const within = (child: string, parent: string) => {
    let node: ReturnType<typeof screen.getByTestId> | null = screen.getByTestId(child, hidden);
    while (node && node.props.testID !== parent) node = node.parent;
    return node !== null;
  };

  it('is a solid bar as in the design: surface with a 1 dp line on top, and a surface2 field with no edge or shadow', async () => {
    const colors = colorsFor('light');
    await show();
    expect(flat('composer')).toMatchObject({ backgroundColor: colors.surface, borderTopColor: colors.line, borderTopWidth: 1 });
    expect(flat('composer-capsule').backgroundColor).toBe(colors.surface2);
    expect(flat('composer-capsule').borderWidth).toBeUndefined();
    expect(flat('composer-capsule').boxShadow).toBeUndefined();
    expect(within('composer-input', 'composer-capsule')).toBe(true);
    expect(within('composer-attach', 'composer-capsule')).toBe(false);
    expect(within('composer-panel-toggle', 'composer-capsule')).toBe(true);
    expect(within('composer-camera', 'composer-capsule')).toBe(true);
    expect(within('composer-send-slot', 'composer-capsule')).toBe(false);
  });

  it('reports how far it floats over the list: gap, everything above the panel, and the bottom inset', async () => {
    const onOverlap = jest.fn();
    await render(createElement(Composer, { accountId: 'a', channelId: 12, messages: [], onSent: jest.fn(), onOverlap }));
    await fireEvent(screen.getByTestId('composer-float'), 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 400, height: 60 } } });
    expect(onOverlap).toHaveBeenLastCalledWith(8 + 60 + 8);
    await fireEvent(screen.getByTestId('composer-float'), 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 400, height: 104 } } });
    expect(onOverlap).toHaveBeenLastCalledWith(8 + 104 + 8);
  });

  it('keeps the overlap when the keyboard opens, so ThreadView does not re-render mid-animation', async () => {
    mockInsetBottom = 24;
    const onOverlap = jest.fn();
    const onSent = jest.fn();
    const composer = () => createElement(Composer, { accountId: 'a', channelId: 12, messages: [], onSent, onOverlap });
    await render(composer());
    await fireEvent(screen.getByTestId('composer-float'), 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 400, height: 60 } } });
    expect(onOverlap).toHaveBeenLastCalledWith(8 + 60 + 24 + 8);
    mockKeyboard.isVisible = true;
    mockKeyboard.height = 300;
    await screen.rerender(composer());
    expect(Object.assign({}, ...[screen.getByTestId('composer').props.style].flat(3).filter(Boolean)).paddingBottom).toBe(8);
    expect(onOverlap).toHaveBeenCalledTimes(1);
  });

  it('draws the mic and send as the same filled 48 dp primary circle outside the field, with no shadow', async () => {
    const colors = colorsFor('light');
    await show();
    expect(flat('composer-mic-face')).toMatchObject({ backgroundColor: colors.primary, width: 48, height: 48 });
    expect(screen.queryByTestId('composer-mic-held', hidden)).toBeNull();
    expect(flat('composer-send')).toMatchObject({ backgroundColor: colors.primary, width: 48, height: 48 });
    expect(flat('composer-send').boxShadow).toBeUndefined();
  });

  it('a recording row sits in the same field', async () => {
    mockVoiceState = { phase: 'recording', locked: true };
    await show();
    expect(screen.getByTestId('composer-voice-capsule', hidden)).toBeTruthy();
  });
});

describe('captions for several files', () => {
  const library = jest.requireMock('expo-image-picker').launchImageLibraryAsync as jest.Mock;
  const stage = jest.requireMock('../src/features/chat/files').stageFile as jest.Mock;

  async function pickPhotos(names: string[]) {
    library.mockResolvedValueOnce({ canceled: false, assets: names.map((name) => ({ uri: `content://${name}`, fileName: name, mimeType: 'image/jpeg', fileSize: 10, type: 'image' })) });
    stage.mockImplementation(async (uri: string) => ({ uri: `file:///staged/${uri.slice(10)}`, size: 10 }));
    await fireEvent.press(screen.getByTestId('composer-attach'));
    await fireEvent.press(screen.getByTestId('attach-photos'));
    await act(async () => undefined);
  }

  it('gives each picked file its own caption and sends the field as the caption for all, in one message', async () => {
    await show();
    await pickPhotos(['a.jpg', 'b.jpg', 'c.jpg']);
    expect(screen.getByTestId('caption-strip')).toBeTruthy();
    expect(screen.getByTestId('composer-input').props.placeholder).toBe('Caption for all');
    await fireEvent.press(screen.getByTestId('caption-tile-1'));
    await fireEvent.changeText(screen.getByTestId('caption-input'), 'Rak belakang');
    await fireEvent.press(screen.getByTestId('caption-done'));
    expect(screen.queryByTestId('caption-input')).toBeNull();
    expect(screen.getByText('Rak belakang')).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId('composer-input'), 'Stok opname gudang');
    await fireEvent.press(screen.getByTestId('composer-send'));
    expect(mockSend).toHaveBeenCalledTimes(1);
    const [outgoing] = mockSend.mock.calls[0] as unknown as [{ text: string; files: { name: string; caption?: string }[] }];
    expect(outgoing.text).toBe('Stok opname gudang');
    expect(outgoing.files.map((file) => [file.name, file.caption])).toEqual([
      ['a.jpg', undefined],
      ['b.jpg', 'Rak belakang'],
      ['c.jpg', undefined],
    ]);
    expect(screen.queryByTestId('caption-strip')).toBeNull();
  });

  it('keeps one file as the plain chip, and moves its caption into the empty message when the others are removed', async () => {
    await show();
    await pickPhotos(['a.jpg', 'b.jpg']);
    await fireEvent.press(screen.getByTestId('caption-tile-0'));
    await fireEvent.changeText(screen.getByTestId('caption-input'), 'Pintu masuk');
    await fireEvent.press(screen.getByTestId('caption-remove-1'));
    expect(screen.queryByTestId('caption-strip')).toBeNull();
    expect(screen.getByTestId('staged-file')).toBeTruthy();
    expect(screen.getByTestId('composer-input').props.value).toBe('Pintu masuk');
    expect(screen.getByTestId('composer-input').props.placeholder).toBe('Write a message');
  });
});


describe('slash commands', () => {
  const said = { id: 41, channelId: 12, authorId: 7, author: 'Budi', body: '<p>Stock is 12 units short</p>', date: 1, type: 'comment', attachments: [], parentId: null, reactions: [] };

  async function showWith(props: Record<string, unknown>) {
    await render(createElement(View, null, createElement(Composer, { accountId: 'a', channelId: 12, messages: [], onSent: jest.fn(), ...props }), createElement(DialogLayer, { root: true })));
  }

  it('draws the command list as the design: 36 dp tile with radius 10, 15/21 command, and rules inset 60 dp', async () => {
    await show();
    await fireEvent.changeText(screen.getByTestId('composer-input'), '/');
    expect(StyleSheet.flatten(screen.getByTestId('slash-poll-tile').props.style)).toMatchObject({ width: 36, height: 36, borderRadius: 10 });
    expect(StyleSheet.flatten(screen.getByTestId('slash-poll-command').props.style)).toMatchObject({ fontSize: 15, lineHeight: 21 });
    expect(StyleSheet.flatten(screen.getByTestId('slash-location-rule').props.style)).toMatchObject({ left: 60, right: 0, height: 1 });
  });

  it('tells the field that / opens commands and lists them only while a command is being typed', async () => {
    await show();
    const input = screen.getByTestId('composer-input');
    expect(input.props.placeholder).toBe('Type / for commands');
    await fireEvent.changeText(input, '/');
    expect(screen.getByTestId('slash-poll')).toBeTruthy();
    expect(screen.getByTestId('slash-location').props.accessibilityLabel).toBe('/location, Share a location');
    expect(screen.queryByTestId('slash-task')).toBeNull();
    await fireEvent.changeText(input, '/po');
    expect(screen.getByTestId('slash-poll')).toBeTruthy();
    expect(screen.queryByTestId('slash-location')).toBeNull();
    await fireEvent.changeText(input, '/zz');
    expect(screen.queryByTestId('slash-suggestions')).toBeNull();
    await fireEvent.changeText(input, '/poll now');
    expect(screen.queryByTestId('slash-suggestions')).toBeNull();
  });

  it('opens the poll sheet from /poll and leaves an empty field instead of sending the command', async () => {
    await show();
    await fireEvent.changeText(screen.getByTestId('composer-input'), '/po');
    await fireEvent.press(screen.getByTestId('slash-poll'));
    expect(screen.getByTestId('poll-sheet')).toBeTruthy();
    expect(screen.getByTestId('composer-input').props.value).toBe('');
    expect(mockSend).not.toHaveBeenCalled();
  });

  it('hands the message the thread offers a task for to the task sheet from /task', async () => {
    const onTask = jest.fn();
    await showWith({ messages: [said], taskMessage: said, onTask });
    await fireEvent.changeText(screen.getByTestId('composer-input'), '/');
    await fireEvent.press(screen.getByTestId('slash-task'));
    expect(onTask).toHaveBeenCalledWith(said);
    expect(screen.getByTestId('composer-input').props.value).toBe('');
  });

  it('pastes the name and link of the document picked from /doc, ready to send', async () => {
    mockActive = { id: 'u1_a', origin: 'https://lab0.test' };
    try {
      await show();
      await fireEvent.changeText(screen.getByTestId('composer-input'), '/do');
      await fireEvent.press(screen.getByTestId('slash-doc'));
      expect(screen.getByTestId('composer-input').props.value).toBe('');
      await act(async () => undefined);
      await fireEvent.press(await screen.findByTestId('doc-picker-9'));
      expect(screen.queryByTestId('doc-picker')).toBeNull();
      expect(screen.getByTestId('composer-input').props.value).toBe('Stock policy\nhttps://lab0.test/odoo/ck.source.text/9');
      expect(mockSend).not.toHaveBeenCalled();
    } finally {
      mockActive = null;
    }
  });

  it('offers no /task when the thread offers no task for any message', async () => {
    await showWith({ messages: [said], taskMessage: null, onTask: jest.fn() });
    await fireEvent.changeText(screen.getByTestId('composer-input'), '/');
    expect(screen.queryByTestId('slash-task')).toBeNull();
    expect(screen.getByTestId('slash-poll')).toBeTruthy();
  });
});
