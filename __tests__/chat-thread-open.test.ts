const mockFeed: { push: ((notifications: unknown[]) => void) | null } = { push: null };
const mockCached = Array.from({ length: 120 }, (_, index) => ({ id: 1001 + index, channelId: 12, authorId: 3, author: 'Sari', body: `<p>pesan ${index + 1}</p>`, date: '2026-11-29 10:00:00', attachments: [], reactions: [] }));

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
  cachedConversations: () => [],
  cachedMessages: (_account: string, _channel: number, limit = 200) => mockCached.slice(-Math.min(limit, 200)),
  forgetAccount: jest.fn(),
  pendingFor: () => [],
  removePending: jest.fn(),
  savePendings: jest.fn(),
  storeConversations: jest.fn(),
  storeMessages: jest.fn(),
  cachedDraft: () => null,
  storeDraft: jest.fn(),
}));
jest.mock('../src/features/chat/files', () => ({ dropFile: jest.fn(), sweepStaging: jest.fn(), clearOpenedFiles: jest.fn(), localFile: jest.fn() }));
jest.mock('expo-network', () => ({ addNetworkStateListener: () => ({ remove: () => undefined }), getNetworkStateAsync: async () => ({ isConnected: true }) }));
jest.mock('expo-crypto', () => ({ randomUUID: () => 'live-key-0000000001' }));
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
const mockMessages = jest.fn();
jest.mock('../src/features/chat/api', () => ({
  ChatClient: class {
    constructor() {
      return new Proxy({}, { get: (_target, name) => (name === 'messages' ? mockMessages : async () => ({})) });
    }
  },
  errorCode: () => 'network',
  sendErrorFrom: (error: unknown) => error,
}));

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

beforeEach(() => {
  jest.resetModules();
  mockMessages.mockReset();
  mockMessages.mockResolvedValue({ data: {} });
});

function startedChat() {
  const chat = require('../src/features/chat/chat') as typeof import('../src/features/chat/chat');
  chat.startChat({ id: 'u1_a', partnerId: 3, origin: 'https://a.test', db: 'a', userId: 1 } as never);
  return chat;
}

describe('opening a thread from the cache', () => {
  it('draws the newest messages first and brings back the rest of the cache once the transition settled', async () => {
    const chat = startedChat();
    const primed = chat.primeThread(12, false);
    expect(primed.messages.map((message) => message.id)).toEqual(mockCached.slice(-20).map((message) => message.id));

    chat.openThread(12, primed.messages);
    await flush();
    expect(chat.getChat().threads[12].messages).toHaveLength(20);

    chat.fillThreadFromCache(12);
    expect(chat.getChat().threads[12].messages.map((message) => message.id)).toEqual(mockCached.map((message) => message.id));
  });

  it('draws only the newest messages again when a thread already in memory is reopened', async () => {
    const chat = startedChat();
    chat.openThread(12, chat.primeThread(12, true).messages);
    await flush();
    expect(chat.primeThread(12, false).messages.map((message) => message.id)).toEqual(mockCached.slice(-20).map((message) => message.id));
    expect(chat.primeThread(12, true).messages).toHaveLength(120);
  });

  it('reads the whole cache at once when a saved position or a linked message needs older messages', () => {
    const chat = startedChat();
    expect(chat.primeThread(12, true).messages).toHaveLength(120);
  });

  it('keeps messages the server sent while the cache was held back', async () => {
    const chat = startedChat();
    const fresh = { id: 5000, model: 'discuss.channel', res_id: 12, author_id: 3, body: '<p>baru</p>', message_type: 'comment' };
    mockMessages.mockResolvedValue({ data: { 'mail.message': [fresh] } });
    chat.openThread(12, chat.primeThread(12, false).messages);
    await flush();
    chat.fillThreadFromCache(12);
    const ids = chat.getChat().threads[12].messages.map((message) => message.id);
    expect(ids).toContain(5000);
    expect(ids).toContain(1001);
  });
});
