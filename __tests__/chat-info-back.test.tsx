import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { BackHandler } from 'react-native';

jest.mock('../src/theme/reduceMotion', () => ({ useReduceMotion: () => true }));
jest.mock('expo-sqlite/kv-store', () => ({ __esModule: true, default: { getItemSync: () => null, setItemSync: () => undefined, removeItemSync: () => undefined } }));
jest.mock('expo-clipboard', () => ({ setStringAsync: jest.fn() }));
jest.mock('expo-router', () => ({ useFocusEffect: require('./fixtures/focus').useFocusEffect, useRouter: () => ({ push: jest.fn(), back: jest.fn(), canGoBack: () => true, replace: jest.fn() }) }));
const { screenFocus } = require('./fixtures/focus') as typeof import('./fixtures/focus');
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
jest.mock('react-native-worklets', () => ({ scheduleOnRN: (fn: (...args: unknown[]) => void, ...args: unknown[]) => fn(...args) }));
jest.mock('react-native-reanimated', () => {
  const { View } = require('react-native');
  const chain = (): unknown => new Proxy(() => undefined, { get: () => chain(), apply: () => chain() });
  return { __esModule: true, default: { View }, Easing: chain(), useReducedMotion: () => true, useSharedValue: (value: unknown) => ({ get: () => value, set: () => undefined, value }), useAnimatedStyle: (style: () => object) => style(), withTiming: (value: unknown) => value, withSpring: (value: unknown) => value };
});
jest.mock('../src/auth/useAccess', () => ({ useCan: () => true }));
jest.mock('../src/features/people/statuses', () => ({ usePartnerStatus: () => null }));
jest.mock('../src/features/call/call', () => ({ startCall: jest.fn() }));
jest.mock('../src/features/chat/chat', () => ({
  useChat: (pick: (state: object) => unknown) => pick({ accountId: 'u1_a', conversations: [] }),
  conversationById: () => ({ id: 7, type: 'chat', name: 'Sari', partnerId: 9 }),
  getChat: () => ({ accountId: 'u1_a' }),
}));
jest.mock('../src/features/chat/selection', () => ({ selectChannel: jest.fn() }));
jest.mock('../src/features/chat/ui/thread/ListSheets', () => ({ SearchSheet: () => null }));
jest.mock('../src/features/chat/ui/thread/MembersSheet', () => ({ InviteSheet: () => null }));
jest.mock('../src/features/chat/ui/thread/RenameSheet', () => ({ RenameSheet: () => null }));
jest.mock('../src/features/chat/ui/NotifySheet', () => ({ NotifySheet: () => null }));
jest.mock('../src/features/chat/ui/Avatar', () => ({ Avatar: () => null }));
jest.mock('../src/features/chat/ui/info/MediaTab', () => ({ MediaTab: () => null }));

const mockConfirm = jest.fn();
jest.mock('../src/ui/dialog', () => ({ ...jest.requireActual('../src/ui/dialog'), confirm: (...args: unknown[]) => mockConfirm(...args) }));
const mockCoworker = jest.requireActual('../src/features/chat/chatInfo').coworkerFrom({ name: { value: 'Kai', effective: 'Kai' }, name_limit: 40 });
const mockInfo = {
  id: 7,
  kind: 'chat',
  name: 'Sari',
  description: '',
  memberCount: 2,
  myRole: null,
  parent: null,
  peer: { partnerId: 9, name: 'Sari' },
  createdBy: null,
  createdOn: null,
  starred: 0,
  commonGroups: 0,
  can: { editInstructions: true, editCoworker: true },
  nextOwner: null,
  instructions: { text: 'Answer in Indonesian.', revisionId: 3, updatedBy: 'Dewi', askedBy: null, updatedOn: Date.UTC(2026, 11, 5, 2, 0), via: null, maxLength: 4000 },
  coworker: mockCoworker,
  mediaCounts: { media: 0, docs: 0, links: 0, audio: 0 },
};
jest.mock('../src/features/chat/chatInfo', () => ({
  ...jest.requireActual('../src/features/chat/chatInfo'),
  keptInfo: () => ({ info: mockInfo, at: Date.UTC(2026, 11, 5, 2, 0) }),
  keepInfo: jest.fn(),
  fetchChatInfo: jest.fn(async () => ({ ok: true, value: mockInfo })),
  fetchMembers: jest.fn(async () => ({ ok: false, code: 'network' })),
  fetchRevisions: jest.fn(async () => ({ ok: true, value: { revisions: [], total: 0 } })),
}));

require('../src/i18n');
const { ChatInfoScreen } = require('../src/features/chat/ui/info/ChatInfoScreen') as typeof import('../src/features/chat/ui/info/ChatInfoScreen');

let backHandlers: (() => boolean)[];

beforeEach(() => {
  screenFocus.focused = true;
  mockConfirm.mockReset();
  backHandlers = [];
  jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_event, handler) => {
    backHandlers.push(handler as () => boolean);
    return { remove: () => (backHandlers = backHandlers.filter((item) => item !== handler)) };
  });
});

afterEach(() => jest.restoreAllMocks());

async function openSettings(onClose = jest.fn()) {
  await render(<ChatInfoScreen channelId={7} twoPane={false} onClose={onClose} />);
  await fireEvent.press(await screen.findByTestId('chat-info-tab-settings'));
  return onClose;
}

async function pressBack() {
  let handled = false;
  await act(async () => {
    handled = backHandlers.at(-1)?.() ?? false;
  });
  return handled;
}

describe('Android back inside chat info', () => {
  it('closes the instructions editor and keeps chat info open', async () => {
    const onClose = await openSettings();
    await fireEvent.press(screen.getByTestId('chat-info-instructions-edit'));
    expect(screen.getByTestId('chat-info-editor')).toBeTruthy();
    expect(await pressBack()).toBe(true);
    expect(screen.queryByTestId('chat-info-editor')).toBeNull();
    expect(screen.getByTestId('chat-info')).toBeTruthy();
    expect(mockConfirm).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
    expect(backHandlers).toHaveLength(0);
  });

  it('asks before throwing away unsaved instructions, and keeps them when told to', async () => {
    const onClose = await openSettings();
    await fireEvent.press(screen.getByTestId('chat-info-instructions-edit'));
    await fireEvent.changeText(screen.getByTestId('chat-info-editor-input'), 'Answer in English.');
    mockConfirm.mockResolvedValueOnce(false);
    expect(await pressBack()).toBe(true);
    expect(mockConfirm).toHaveBeenCalledWith(expect.objectContaining({ testID: 'chat-info-discard' }));
    expect(screen.getByTestId('chat-info-editor-input').props.value).toBe('Answer in English.');
    mockConfirm.mockResolvedValueOnce(true);
    expect(await pressBack()).toBe(true);
    await waitFor(() => expect(screen.queryByTestId('chat-info-editor')).toBeNull());
    expect(screen.getByTestId('chat-info')).toBeTruthy();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('closes the instructions history and keeps chat info open', async () => {
    const onClose = await openSettings();
    await fireEvent.press(screen.getByTestId('chat-info-history'));
    expect(screen.getByTestId('chat-info-history-panel')).toBeTruthy();
    expect(await pressBack()).toBe(true);
    expect(screen.queryByTestId('chat-info-history-panel')).toBeNull();
    expect(screen.getByTestId('chat-info')).toBeTruthy();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('closes the Coworker name editor and keeps chat info open', async () => {
    const onClose = await openSettings();
    await fireEvent.press(screen.getByTestId('chat-info-cw-name'));
    expect(screen.getByTestId('chat-info-name-editor')).toBeTruthy();
    expect(await pressBack()).toBe(true);
    expect(screen.queryByTestId('chat-info-name-editor')).toBeNull();
    expect(screen.getByTestId('chat-info')).toBeTruthy();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('leaves Android back to a screen pushed over a panel, such as an answered call', async () => {
    const onClose = jest.fn();
    const element = () => <ChatInfoScreen channelId={7} twoPane={false} onClose={onClose} />;
    const view = await render(element());
    await fireEvent.press(await screen.findByTestId('chat-info-tab-settings'));
    await fireEvent.press(screen.getByTestId('chat-info-instructions-edit'));
    await fireEvent.changeText(screen.getByTestId('chat-info-editor-input'), 'Answer in English.');
    expect(backHandlers).toHaveLength(1);
    screenFocus.focused = false;
    await view.rerender(element());
    expect(backHandlers).toHaveLength(0);
    screenFocus.focused = true;
    await view.rerender(element());
    expect(backHandlers).toHaveLength(1);
    expect(screen.getByTestId('chat-info-editor-input').props.value).toBe('Answer in English.');
    expect(mockConfirm).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('leaves the main page to the screen above it', async () => {
    await openSettings();
    expect(backHandlers).toHaveLength(0);
  });
});
