let mockSocket: (state: 'connecting' | 'open' | 'closed', reconnected: boolean) => void = () => undefined;
const mockSummaries: unknown[] = [];
let mockCachedSummary: unknown = null;
const mockCalls: { method: string; args: unknown[] }[] = [];
const mockPages: { resolve: (body: unknown) => void; reject: (error: unknown) => void; cursor: unknown }[] = [];
let mockNotify: (notifications: unknown[]) => void = () => undefined;

const mockAppStates: ((next: string) => void)[] = [];
jest.mock('react-native', () => ({
  Platform: { OS: 'android' },
  AppState: {
    currentState: 'active',
    addEventListener: (_type: string, listener: (next: string) => void) => {
      mockAppStates.push(listener);
      return { remove: () => undefined };
    },
  },
}));
jest.mock('../src/features/call/native', () => ({ callNative: () => ({ isInPictureInPicture: () => false, isResumed: () => true }), onCallAction: () => () => undefined }));
jest.mock('../src/features/people/photos', () => ({ notePhotos: jest.fn(), notePhotoList: jest.fn() }));
jest.mock('../src/auth/session', () => ({ onAccountForgotten: () => () => undefined, markExpired: jest.fn(), tokenFor: jest.fn(async () => null) }));
jest.mock('../src/features/chat/db', () => ({
  cachedSummary: () => mockCachedSummary,
  storeSummary: (_account: string, summary: unknown) => mockSummaries.push(summary),
  allPendingFileUris: () => [],
  cachedConversations: () => [],
  cachedMessages: () => [],
  dropConversation: jest.fn(),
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
jest.mock('expo-network', () => require('./fixtures/network').expoNetwork);
jest.mock('expo-crypto', () => ({ randomUUID: () => 'uuid' }));
jest.mock('../src/api/odoo', () => ({ bearer: jest.fn(), route: jest.fn(), rpc: jest.fn(), sessionCookie: jest.fn(), onSessionOpened: jest.fn(), ApiError: class extends Error {} }));
jest.mock('../src/features/chat/realtime', () => ({
  Realtime: class {
    constructor(_client: unknown, onNotifications: (notifications: unknown[]) => void, onState: typeof mockSocket) {
      mockNotify = onNotifications;
      mockSocket = onState;
    }
    start() {}
    stop() {}
    reconnectNow() {
      mockSocket('connecting', false);
    }
  },
}));
jest.mock('../src/features/chat/api', () => ({
  ChatClient: class {
    constructor() {
      return new Proxy(
        {},
        {
          get: (_target, method: string) => (...args: unknown[]) => {
            mockCalls.push({ method, args });
            if (method === 'conversations') return new Promise((resolve, reject) => mockPages.push({ resolve, reject, cursor: args[0] }));
            return Promise.resolve({});
          },
        },
      );
    }
  },
  errorCode: () => 'network',
  sendErrorFrom: (error: unknown) => error,
}));

const chat = require('../src/features/chat/chat') as typeof import('../src/features/chat/chat');
const fixture = require('./fixtures/network') as typeof import('./fixtures/network');
const { AppState } = require('react-native') as { AppState: { currentState: string } };

function moveApp(next: 'active' | 'background') {
  AppState.currentState = next;
  mockAppStates.forEach((listener) => listener(next));
}

const account = { id: 'u1_a', partnerId: 3, origin: 'https://a.test', db: 'a', userId: 1 };
const page = { conversations: [], next_cursor: null, archived_count: 2, archived_unread: 1 };

async function settle() {
  for (let i = 0; i < 10; i += 1) await Promise.resolve();
}

beforeEach(() => {
  jest.useFakeTimers();
  mockPages.length = 0;
  mockSummaries.length = 0;
  mockCachedSummary = null;
  fixture.setNetwork({ isConnected: true, isInternetReachable: true });
});

afterEach(() => {
  chat.stopChat();
  fixture.setNetwork({ isConnected: true, isInternetReachable: true });
  jest.useRealTimers();
});

test('the offline banner leaves as soon as the chat socket opens, though the network reading still says offline', async () => {
  chat.startChat(account as never);
  await settle();
  fixture.setNetwork({ isConnected: false, isInternetReachable: false });
  await jest.advanceTimersByTimeAsync(2500);
  expect(chat.getChat().online).toBe(false);
  mockSocket('open', true);
  expect(chat.getChat().online).toBe(true);
});

test('after an outage that ends while the app is in the background, the banner clears on return though Android sends no event', async () => {
  chat.startChat(account as never);
  await settle();
  mockPages.shift()?.resolve(page);
  await settle();
  moveApp('background');
  fixture.setNetwork({ isConnected: false, isInternetReachable: false });
  await jest.advanceTimersByTimeAsync(6000);
  fixture.setNetworkSilently({ isConnected: true, isInternetReachable: true });
  await jest.advanceTimersByTimeAsync(12000);
  expect(chat.getChat().online).toBe(false);
  moveApp('active');
  await settle();
  expect(chat.getChat().online).toBe(true);
});

test('a list that loads from the server proves the connection and clears the banner', async () => {
  chat.startChat(account as never);
  await settle();
  mockPages.shift()?.resolve(page);
  await settle();
  fixture.setNetwork({ isConnected: false });
  await jest.advanceTimersByTimeAsync(2500);
  expect(chat.getChat().online).toBe(false);
  const pull = chat.refreshConversations();
  await settle();
  mockPages.shift()?.resolve(page);
  await pull;
  expect(chat.getChat().online).toBe(true);
});

test('when the network reading is stuck on unreachable, a list that later fails to load still brings the banner back', async () => {
  fixture.setNetwork({ isConnected: true, isInternetReachable: false });
  chat.startChat(account as never);
  await settle();
  mockPages.shift()?.resolve(page);
  await settle();
  await jest.advanceTimersByTimeAsync(2500);
  expect(chat.getChat().online).toBe(true);
  const pull = chat.refreshConversations();
  await settle();
  mockPages.shift()?.reject(new TypeError('Network request failed'));
  await pull;
  await jest.advanceTimersByTimeAsync(2500);
  expect(chat.getChat().online).toBe(false);
});

test('a real outage still shows the banner after the short grace, and a blip shorter than that never does', async () => {
  chat.startChat(account as never);
  await settle();
  fixture.setNetwork({ isConnected: false });
  await jest.advanceTimersByTimeAsync(1000);
  expect(chat.getChat().online).toBe(true);
  fixture.setNetwork({ isConnected: true, isInternetReachable: true });
  await jest.advanceTimersByTimeAsync(3000);
  expect(chat.getChat().online).toBe(true);
  fixture.setNetwork({ isConnected: false });
  await jest.advanceTimersByTimeAsync(2500);
  expect(chat.getChat().online).toBe(false);
});

test('the archive card, filters and shortcuts come from the last list of this account before the network answers', async () => {
  mockCachedSummary = { features: { on: ['chat_filters', 'agents'], isAdmin: 'yes' }, archivedSummary: { count: 4, unread: 1 }, starred: 3 };
  chat.startChat(account as never);
  expect(chat.getChat().archivedSummary).toEqual({ count: 4, unread: 1 });
  expect(chat.getChat().starred).toBe(3);
  expect(chat.getChat().features.on).toEqual(['chat_filters', 'agents']);
  expect(chat.getChat().features.isAdmin).toBe(false);
  await settle();
  mockPages.shift()?.resolve(page);
  await settle();
  expect(mockSummaries.at(-1)).toMatchObject({ archivedSummary: { count: 2, unread: 1 }, starred: 3 });
});
