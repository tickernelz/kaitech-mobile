import { render, screen, waitFor, within } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { colorsFor } from '../src/theme/tokens';

jest.mock('../src/theme/reduceMotion', () => ({ useReduceMotion: () => true }));
jest.mock('expo-sqlite/kv-store', () => ({ __esModule: true, default: { getItemSync: () => null, setItemSync: () => undefined, removeItemSync: () => undefined } }));
jest.mock('expo-clipboard', () => ({ setStringAsync: jest.fn() }));
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn(), back: jest.fn(), canGoBack: () => true, replace: jest.fn() }) }));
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
  can: {},
  nextOwner: null,
  instructions: { text: '', updatedBy: null, updatedOn: null },
  coworker: null,
  mediaCounts: { media: 0, docs: 0, links: 0, audio: 0 },
};
jest.mock('../src/features/chat/chatInfo', () => ({
  ...jest.requireActual('../src/features/chat/chatInfo'),
  keptInfo: () => ({ info: mockInfo, at: Date.UTC(2026, 11, 5, 2, 0) }),
  keepInfo: jest.fn(),
  fetchChatInfo: jest.fn(async () => ({ ok: false, code: 'network' })),
  fetchMembers: jest.fn(async () => ({ ok: false, code: 'network' })),
}));

require('../src/i18n');
const { ChatInfoScreen } = require('../src/features/chat/ui/info/ChatInfoScreen') as typeof import('../src/features/chat/ui/info/ChatInfoScreen');

describe('Chat info offline note as the design draws the offline state', () => {
  it('shows the cached info with a neutralBand note and the wifi-off icon when the refresh has no network', async () => {
    await render(<ChatInfoScreen channelId={7} twoPane={false} onClose={() => undefined} />);
    const note = await waitFor(() => screen.getByTestId('chat-info-offline'));
    expect(StyleSheet.flatten(note.props.style).backgroundColor).toBe(colorsFor('light').neutralBand);
    expect(within(note).getByTestId('icon-wifiOff', { includeHiddenElements: true })).toBeTruthy();
  });
});
