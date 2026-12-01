const mockFeed: { push: ((notifications: unknown[]) => void) | null } = { push: null };
const mockRead = jest.fn(async () => ({}));
const mockConversation = { id: 12, type: 'channel', name: 'Rilis', partnerId: null, photo: null, unread: 0, mutedUntil: null, activityAt: 0, last: null, pinned: null, archived: null };

jest.mock('react-native', () => ({
  Platform: { OS: 'android' },
  AppState: { currentState: 'active', addEventListener: () => ({ remove: () => undefined }) },
}));
jest.mock('../src/features/call/native', () => ({ callNative: () => ({ isInPictureInPicture: () => false, isResumed: () => true }), onCallAction: () => () => undefined }));
jest.mock('../src/features/people/photos', () => ({ notePhotos: jest.fn(), notePhotoList: jest.fn() }));
jest.mock('../src/auth/session', () => ({ onAccountForgotten: () => () => undefined, markExpired: jest.fn(), tokenFor: jest.fn(async () => null) }));
jest.mock('../src/api/odoo', () => ({ bearer: jest.fn(), route: jest.fn(), sessionCookie: jest.fn(), onSessionOpened: jest.fn(), ApiError: class extends Error {} }));
jest.mock('../src/features/chat/db', () => ({
  cachedSummary: () => null,
  storeSummary: jest.fn(),
  allPendingFileUris: () => [],
  cachedConversations: () => [mockConversation],
  cachedMessages: () => [],
  forgetAccount: jest.fn(),
  pendingFor: () => [],
  removePending: jest.fn(),
  savePending: jest.fn(),
  storeConversations: jest.fn(),
  storeMessages: jest.fn(),
  cachedDraft: () => null,
  storeDraft: jest.fn(),
}));
jest.mock('../src/features/chat/files', () => ({ dropFile: jest.fn(), sweepStaging: jest.fn(), clearOpenedFiles: jest.fn(), localFile: jest.fn() }));
jest.mock('expo-network', () => ({ addNetworkStateListener: () => ({ remove: () => undefined }), getNetworkStateAsync: async () => ({ isConnected: true }) }));
jest.mock('expo-crypto', () => ({ randomUUID: () => 'read-key-0000000001' }));
jest.mock('../src/features/chat/realtime', () => ({
  Realtime: class {
    constructor(_client: unknown, onNotifications: (notifications: unknown[]) => void) {
      mockFeed.push = onNotifications;
    }
    start() {
      return undefined;
    }
    stop() {
      return undefined;
    }
    reconnectNow() {
      return undefined;
    }
  },
}));
jest.mock('../src/features/chat/api', () => ({
  ChatClient: class {
    constructor() {
      return new Proxy({}, { get: (_target, name) => (name === 'markAsRead' ? mockRead : () => new Promise(() => undefined)) });
    }
  },
  errorCode: () => 'network',
  sendErrorFrom: (error: unknown) => error,
}));

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
let nextId = 500;

function arrives(authorId = 4) {
  nextId += 1;
  mockFeed.push?.([
    {
      type: 'discuss.channel/new_message',
      payload: { id: 12, data: { 'mail.message': [{ id: nextId, model: 'discuss.channel', res_id: 12, author_id: authorId, body: `<p>pesan ${nextId}</p>`, message_type: 'comment', date: '2026-11-30 10:00:00' }] } },
    },
  ]);
  return nextId;
}

function startedChat() {
  const chat = require('../src/features/chat/chat') as typeof import('../src/features/chat/chat');
  chat.startChat({ id: 'u1_a', partnerId: 3, origin: 'https://a.test', db: 'a', userId: 1 } as never);
  return chat;
}

const unread = (chat: typeof import('../src/features/chat/chat')) => chat.getChat().conversations.find((item) => item.id === 12)?.unread;

beforeEach(() => {
  jest.resetModules();
  mockRead.mockClear();
});

describe('reading a chat only while its newest message is on screen', () => {
  it('reads a message that arrives while the reader is at the bottom', async () => {
    const chat = startedChat();
    chat.openThread(12, []);
    await pause(450);
    mockRead.mockClear();
    const id = arrives();
    await pause(450);
    expect(mockRead).toHaveBeenCalledWith(12, id);
    expect(unread(chat)).toBe(0);
  });

  it('leaves a message unread and counts it while the reader is up in the list, then reads it at the bottom', async () => {
    const chat = startedChat();
    chat.openThread(12, []);
    await pause(450);
    mockRead.mockClear();
    chat.setThreadAtBottom(12, false);
    arrives();
    const last = arrives();
    await pause(450);
    expect(mockRead).not.toHaveBeenCalled();
    expect(unread(chat)).toBe(2);

    chat.setThreadAtBottom(12, true);
    await pause(450);
    expect(mockRead).toHaveBeenCalledWith(12, last);
    expect(unread(chat)).toBe(0);
  });

  it('does not read a chat opened away from the bottom, such as at its new-message line', async () => {
    const chat = startedChat();
    chat.openThread(12, [], false);
    arrives();
    await pause(450);
    expect(mockRead).not.toHaveBeenCalled();
    expect(unread(chat)).toBe(1);
  });

  it('forgets the position when the chat closes so the next opening starts from what the screen says', async () => {
    const chat = startedChat();
    const close = chat.openThread(12, [], false);
    close();
    chat.openThread(12, []);
    const id = arrives();
    await pause(450);
    expect(mockRead).toHaveBeenCalledWith(12, id);
  });
});
