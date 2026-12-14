import { render } from '@testing-library/react-native';

let mockResponse: unknown = null;
jest.mock('expo-notifications', () => ({ useLastNotificationResponse: () => mockResponse }));
const mockPush = jest.fn();
const mockNavigate = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush, navigate: mockNavigate }) }));
const mockSwitch = jest.fn();
const account = { id: 'u887_a', db: 'lab0', userId: 887, origin: 'https://lab0.test' };
jest.mock('../src/auth/session', () => ({
  getSession: () => ({ accounts: [account], activeId: account.id }),
  switchAccount: (id: string) => mockSwitch(id),
  onAccountForgotten: () => () => undefined,
}));
jest.mock('../src/i18n', () => ({ useLanguage: () => ({ language: 'id' }) }));
jest.mock('../src/features/call/native', () => ({ callNative: () => null, onMessageOpen: () => () => undefined }));
jest.mock('../src/features/chat/chat', () => ({
  startChat: jest.fn(),
  stopChat: jest.fn(),
  useChat: (pick: (state: object) => unknown) => pick({ openChannels: [], conversations: [], accountId: null }),
}));
jest.mock('../src/features/chat/notify', () => ({ mirrorLanguage: jest.fn(), mirrorMuted: jest.fn(), mirrorOpen: jest.fn() }));
jest.mock('expo-sqlite/kv-store', () => ({ getItemSync: () => null, setItemSync: jest.fn(), removeItemSync: jest.fn(), getAllKeysSync: () => [] }));
jest.mock('../src/features/chat/push', () => ({
  pushData: (response: { notification: { request: { content: { data: Record<string, unknown> } } } } | null) => response?.notification.request.content.data ?? {},
  channelFromNotification: (data: Record<string, unknown>) => (data.model === 'discuss.channel' ? Number(data.res_id) : null),
  refreshPush: jest.fn(),
}));
jest.mock('../src/features/profile/profile', () => ({ refreshProfile: jest.fn() }));
const mockOpen = jest.fn();
jest.mock('../src/features/notifications/target', () => ({
  ...jest.requireActual('../src/features/notifications/target'),
  useOpenTarget: () => mockOpen,
}));

const { ChatRuntime } = require('../src/features/chat/ChatRuntime') as typeof import('../src/features/chat/ChatRuntime');

let next = 0;
function tapped(data: Record<string, unknown>) {
  next += 1;
  mockResponse = { notification: { request: { identifier: `push-${next}`, content: { data } } } };
}

beforeEach(() => {
  mockPush.mockClear();
  mockNavigate.mockClear();
  mockOpen.mockClear();
  mockSwitch.mockClear();
});

describe('tapping a push', () => {
  it('a task assignment push opens that task through the shared target', async () => {
    tapped({ model: 'project.task', res_id: '4185', db: 'lab0', uid: '887' });
    await render(<ChatRuntime account={account as never} />);
    expect(mockOpen).toHaveBeenCalledWith({ kind: 'task', id: 4185 });
    expect(mockPush).not.toHaveBeenCalled();
  });

  it('a chat push still opens the chat, and a push for another account switches first', async () => {
    tapped({ model: 'discuss.channel', res_id: '4', db: 'lab0', uid: '887' });
    await render(<ChatRuntime account={account as never} />);
    expect(mockNavigate).toHaveBeenCalledWith({ pathname: '/', params: { channel: '4' } });
    expect(mockOpen).not.toHaveBeenCalled();
    tapped({ model: 'project.task', res_id: '4185', db: 'other', uid: '887' });
    await render(<ChatRuntime account={account as never} />);
    expect(mockOpen).not.toHaveBeenCalled();
    expect(mockNavigate).toHaveBeenLastCalledWith('/');
  });

  it('a record without its own screen goes to the same target, which opens the web', async () => {
    tapped({ model: 'kaitech.contract', res_id: '8', db: 'lab0', uid: '887' });
    await render(<ChatRuntime account={account as never} />);
    expect(mockOpen).toHaveBeenCalledWith({ kind: 'web', model: 'kaitech.contract', id: 8 });
  });
});
