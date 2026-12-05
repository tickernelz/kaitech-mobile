import { fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { colorsFor } from '../src/theme/tokens';

jest.mock('../src/theme/reduceMotion', () => ({ useReduceMotion: () => true }));
jest.mock('expo-sqlite/kv-store', () => ({ __esModule: true, default: { getItemSync: () => null, setItemSync: () => undefined, removeItemSync: () => undefined } }));
jest.mock('expo-clipboard', () => ({ setStringAsync: jest.fn() }));
const mockRouter = { push: jest.fn(), back: jest.fn(), canGoBack: () => true, replace: jest.fn(), dismissAll: jest.fn(), navigate: jest.fn(), dismissTo: jest.fn() };
jest.mock('expo-router', () => ({ useRouter: () => mockRouter, router: mockRouter, useLocalSearchParams: () => ({ id: '9', name: 'Sari' }) }));
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
jest.mock('react-native-worklets', () => ({ scheduleOnRN: (fn: (...args: unknown[]) => void, ...args: unknown[]) => fn(...args) }));
jest.mock('react-native-reanimated', () => {
  const { View } = require('react-native');
  const chain = (): unknown => new Proxy(() => undefined, { get: () => chain(), apply: () => chain() });
  return { __esModule: true, default: { View }, Easing: chain(), useReducedMotion: () => true, useSharedValue: (value: unknown) => ({ get: () => value, set: () => undefined, value }), useAnimatedStyle: (style: () => object) => style(), withTiming: (value: unknown) => value, withSpring: (value: unknown) => value };
});
let mockTeam = true;
jest.mock('../src/auth/useAccess', () => ({ useCan: () => mockTeam }));
jest.mock('../src/auth/session', () => ({ useSession: () => ({ active: { id: 'u1_a', partnerId: 1, origin: 'https://lab0.example' } }), onAccountForgotten: () => () => undefined }));
jest.mock('../src/features/people/statuses', () => ({ usePartnerStatus: () => null }));
const mockStartCall = jest.fn();
jest.mock('../src/features/call/call', () => ({ startCall: (...args: unknown[]) => mockStartCall(...args) }));
jest.mock('../src/features/chat/chat', () => ({
  useChat: (pick: (state: object) => unknown) => pick({ accountId: 'u1_a', conversations: [], threads: {}, partnerId: 1 }),
  conversationById: () => ({ id: 7, type: 'channel', name: 'Gudang', partnerId: null }),
  getChat: () => ({ accountId: 'u1_a', origin: 'https://lab0.example' }),
}));
jest.mock('../src/features/chat/selection', () => ({ selectChannel: jest.fn() }));
jest.mock('../src/features/chat/ui/thread/ListSheets', () => ({ SearchSheet: () => null }));
jest.mock('../src/features/chat/ui/thread/MembersSheet', () => ({ InviteSheet: () => null }));
jest.mock('../src/features/chat/ui/thread/RenameSheet', () => ({ RenameSheet: () => null }));
jest.mock('../src/features/chat/ui/NotifySheet', () => ({ NotifySheet: () => null }));
jest.mock('../src/features/chat/ui/Avatar', () => ({ Avatar: () => null }));
jest.mock('../src/features/chat/ui/info/MediaTab', () => ({ MediaTab: () => null }));
jest.mock('../src/features/chat/ui/TileMap', () => ({ TileMap: () => null }));

const mockPerson = { partnerId: 9, name: 'Sari Wulandari', email: 'sari@example.com', phone: '+62 811', presence: 'online', external: false, status: '', title: 'Konsultan', company: 'Kaitech' };
let mockCard: { data: typeof mockPerson | null; loading: boolean; error?: unknown } = { data: mockPerson, loading: false };
jest.mock('../src/api/resource', () => ({ useResource: () => ({ ...mockCard, refresh: jest.fn() }) }));
const mockChatWith = jest.fn();
jest.mock('../src/features/people/card', () => ({ ...jest.requireActual('../src/features/people/card'), chatWith: (...args: unknown[]) => mockChatWith(...args), openChat: (...args: unknown[]) => mockChatWith(...args) }));

const mockInfo = {
  id: 7,
  kind: 'channel',
  name: 'Gudang',
  description: '',
  memberCount: 2,
  myRole: 'owner',
  parent: null,
  peer: null,
  createdBy: 'Budi',
  createdOn: Date.UTC(2026, 10, 1),
  starred: 2,
  commonGroups: null,
  can: { addMembers: true, editInfo: true, editInstructions: true, editCoworker: false },
  nextOwner: null,
  instructions: { text: '', updatedBy: null, updatedOn: null, revisionId: null, maxLength: 2000 },
  coworker: null,
  mediaCounts: { media: 0, docs: 0, links: 0, audio: 0 },
};
const mockMembers = [
  { memberId: 1, partnerId: 1, name: 'Saya', role: 'owner', isSelf: true, isAgent: false },
  { memberId: 2, partnerId: 2, name: 'Budi', role: 'admin', isSelf: false, isAgent: false },
];
jest.mock('../src/features/chat/chatInfo', () => ({
  ...jest.requireActual('../src/features/chat/chatInfo'),
  keptInfo: () => ({ info: mockInfo, at: Date.UTC(2026, 11, 5, 2, 0) }),
  keepInfo: jest.fn(),
  fetchChatInfo: jest.fn(async () => ({ ok: true, value: mockInfo })),
  fetchMembers: jest.fn(async () => ({ ok: true, value: { members: mockMembers, total: 2 } })),
}));

const i18n = require('../src/i18n').default as typeof import('../src/i18n').default;
const { PersonScreen } = require('../src/app/person/[id]') as typeof import('../src/app/person/[id]');
const { ChatInfoScreen } = require('../src/features/chat/ui/info/ChatInfoScreen') as typeof import('../src/features/chat/ui/info/ChatInfoScreen');
const { PlaceScreen } = require('../src/features/chat/ui/PlaceScreen') as typeof import('../src/features/chat/ui/PlaceScreen');

const light = colorsFor('light');
const flat = (id: string) => StyleSheet.flatten(screen.getByTestId(id).props.style);

beforeEach(() => {
  mockTeam = true;
  mockCard = { data: mockPerson, loading: false };
  mockChatWith.mockReset();
  mockStartCall.mockReset();
  Object.values(mockRouter).forEach((fn) => typeof fn === 'function' && 'mockReset' in fn && (fn as jest.Mock).mockReset());
});

describe('Person profile as the design draws it (Karyawan · Profil)', () => {
  it('draws 48 dp select tiles with radius 10, one bordered card of facts with rules from 14 dp, and the presence chip', async () => {
    await render(<PersonScreen />);
    expect(screen.getByTestId('push-header-top')).toBeTruthy();
    expect(screen.getByText('Sari Wulandari')).toBeTruthy();
    expect(screen.getByTestId('person-meta')).toHaveTextContent('Konsultan · Kaitech');
    for (const key of ['message', 'call', 'email']) {
      expect(flat(`person-${key}-tile`)).toMatchObject({ width: 48, height: 48, borderRadius: 10, backgroundColor: light.select });
    }
    expect(flat('person-facts')).toMatchObject({ backgroundColor: light.surface, borderColor: light.line, borderRadius: 10, borderWidth: 1 });
    const rules = screen.getAllByTestId('person-rule');
    expect(rules).toHaveLength(3);
    expect(StyleSheet.flatten(rules[0].props.style)).toMatchObject({ height: 1, marginLeft: 14, backgroundColor: light.line });
    expect(screen.getByTestId('person-presence-online')).toHaveTextContent('Online');
  });

  it('opens the chat from the Chat tile and starts a call from the Call tile through the server chat', async () => {
    mockChatWith.mockResolvedValue(41);
    await render(<PersonScreen />);
    await fireEvent.press(screen.getByTestId('person-message'));
    await waitFor(() => expect(mockRouter.navigate).toHaveBeenCalledWith({ pathname: '/', params: { channel: '41' } }));
    await fireEvent.press(screen.getByTestId('person-call'));
    await waitFor(() => expect(mockStartCall).toHaveBeenCalledWith({ channelId: 41, channelName: 'Sari Wulandari' }));
    expect(mockRouter.push).toHaveBeenCalledWith({ pathname: '/call/[id]', params: { id: '41' } });
  });

  it('says why the chat did not open when the server refuses', async () => {
    mockChatWith.mockRejectedValue(new Error('boom'));
    await render(<PersonScreen />);
    await fireEvent.press(screen.getByTestId('person-message'));
    await waitFor(() => expect(screen.getByTestId('person-failed')).toHaveTextContent(i18n.t('errors.unknown')));
    expect(mockRouter.navigate).not.toHaveBeenCalled();
  });

  it('offers no Chat, Call or Email for an external contact without email, and no Call without team access', async () => {
    mockCard = { data: { ...mockPerson, external: true, email: '' }, loading: false };
    await render(<PersonScreen />);
    expect(screen.queryByTestId('person-actions')).toBeNull();
    expect(screen.queryByTestId('person-more')).toBeNull();
    mockTeam = false;
    mockCard = { data: mockPerson, loading: false };
    await render(<PersonScreen />);
    expect(screen.getByTestId('person-message')).toBeTruthy();
    expect(screen.queryByTestId('person-call')).toBeNull();
  });

  it('shows the empty state when the person is not available', async () => {
    mockCard = { data: null, loading: false };
    await render(<PersonScreen />);
    expect(screen.getByTestId('person-empty')).toBeTruthy();
    expect(screen.queryByTestId('person-facts')).toBeNull();
  });
});

describe('Chat info in the Kaitim language', () => {
  it('sits on canvas with select tiles, a segmented tab track, and setting rows in a bordered card with neutral tiles', async () => {
    await render(<ChatInfoScreen channelId={7} twoPane={false} onClose={() => undefined} />);
    expect(flat('chat-info').backgroundColor).toBe(light.canvas);
    expect(flat('chat-info-link-tile')).toMatchObject({ width: 48, height: 48, borderRadius: 10, backgroundColor: light.select });
    const track = within(screen.getByTestId('chat-info-tabs')).getByTestId('chat-info-tab');
    expect(StyleSheet.flatten(track.props.style).backgroundColor).toBe(light.surface2);
    await fireEvent.press(screen.getByTestId('chat-info-tab-settings'));
    const row = screen.getByTestId('chat-info-notifications');
    let card = row.parent;
    while (card && StyleSheet.flatten(card.props.style)?.borderWidth !== 1) card = card.parent;
    expect(StyleSheet.flatten(card?.props.style)).toMatchObject({ borderRadius: 10, borderWidth: 1, backgroundColor: light.surface, borderColor: light.line });
    expect(StyleSheet.flatten(screen.getByTestId('chat-info-instructions').props.style)).toMatchObject({ backgroundColor: light.surface, borderColor: light.line, borderRadius: 10 });
    expect(screen.getByText('Conversation').props.style).not.toContainEqual(expect.objectContaining({ color: light.primary }));
  });

  it('lists members in one bordered card with chips for owner and admin', async () => {
    await render(<ChatInfoScreen channelId={7} twoPane={false} onClose={() => undefined} />);
    const list = await waitFor(() => screen.getByTestId('chat-info-member-list'));
    expect(StyleSheet.flatten(list.props.style)).toMatchObject({ borderRadius: 10, borderWidth: 1, backgroundColor: light.surface });
    expect(within(screen.getByTestId('chat-info-badge-2')).getByText('Admin')).toBeTruthy();
    expect(screen.getByTestId('chat-info-add')).toBeTruthy();
  });
});

describe('Place screen bar', () => {
  it('closes from the pushed bar when the location message is gone', async () => {
    await render(<PlaceScreen channelId={7} messageId={3} />);
    const missing = screen.getByTestId('place-missing');
    expect(within(missing).getByTestId('push-header-top')).toBeTruthy();
  });
});

describe('Solid surfaces', () => {
  it('keeps every colour opaque except the design scrim', () => {
    for (const scheme of ['light', 'dark'] as const) {
      const translucent = Object.entries(colorsFor(scheme)).filter(([name, value]) => name !== 'scrim' && !/^#[0-9A-Fa-f]{6}$/.test(value));
      expect(translucent).toEqual([]);
    }
  });
});
