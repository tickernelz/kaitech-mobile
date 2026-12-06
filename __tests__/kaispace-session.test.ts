const mockSecure = new Map<string, string>();
const mockKv = new Map<string, string>();

jest.mock('expo-secure-store', () => ({
  WHEN_UNLOCKED_THIS_DEVICE_ONLY: 0,
  getItemAsync: async (key: string) => mockSecure.get(key) ?? null,
  setItemAsync: async (key: string, value: string) => void mockSecure.set(key, value),
  deleteItemAsync: async (key: string) => void mockSecure.delete(key),
}));
jest.mock('expo-sqlite/kv-store', () => ({
  __esModule: true,
  default: {
    getItemSync: (key: string) => mockKv.get(key) ?? null,
    setItemSync: (key: string, value: string) => mockKv.set(key, value),
    removeItemSync: (key: string) => mockKv.delete(key),
    getAllKeysSync: () => [...mockKv.keys()],
  },
}));
jest.mock('expo-file-system', () => ({ File: class {}, UploadType: {} }));
jest.mock('../src/lock/lock', () => ({ resetLock: jest.fn() }));
jest.mock('../src/i18n', () => ({ __esModule: true, default: { language: 'en', getFixedT: () => (key: string) => key } }));

type Answer = { status: number; body?: unknown } | 'offline';
type Seen = { path: string; method: string; auth: string | null; body: unknown };

const seen: Seen[] = [];
let answers: Record<string, Answer[]> = {};

function jwt(expiresInSeconds: number): string {
  const claims = Buffer.from(JSON.stringify({ userId: 'k1', exp: Math.floor(Date.now() / 1000) + expiresInSeconds })).toString('base64url');
  return `eyJhbGciOiJIUzI1NiJ9.${claims}.sig`;
}

const ticket = (over: Record<string, unknown> = {}): Answer => ({ status: 200, body: { ticket: 't-' + Math.random(), expires_in: 60, base_url: 'https://kaispace.test/', ...over } });
const exchanged = (role = 'user', token = jwt(30 * 86400)): Answer => ({ status: 200, body: { token, user: { id: 'k1', email: 'ana@kaitech.test', displayName: 'Ana', accountRole: role } } });
const rooms = (list: unknown[] = [{ id: 'r1', name: 'Kaitech Office', slug: '123456', playerCount: 3, maxPlayers: 50, ownerDisplayName: 'Budi' }]): Answer => ({ status: 200, body: { rooms: list } });

global.fetch = jest.fn(async (url: string, init: RequestInit = {}) => {
  const { pathname, origin } = new URL(url);
  const key = origin + pathname;
  const headers = (init.headers ?? {}) as Record<string, string>;
  seen.push({ path: pathname, method: init.method ?? 'GET', auth: headers.Authorization ?? null, body: init.body ? JSON.parse(String(init.body)) : undefined });
  const next = answers[key]?.shift();
  if (!next) throw new Error('unexpected ' + key);
  if (next === 'offline') throw new TypeError('Network request failed');
  return { status: next.status, text: async () => JSON.stringify(next.body ?? {}) } as Response;
}) as typeof fetch;

const { addAccount, removeAccount, getSession } = require('../src/auth/session') as typeof import('../src/auth/session');
const { readLobby, createRoom } = require('../src/features/kaispace/api') as typeof import('../src/features/kaispace/api');
const { kaispaceSession } = require('../src/features/kaispace/session') as typeof import('../src/features/kaispace/session');
const { ApiError } = require('../src/api/odoo') as typeof import('../src/api/odoo');
const { AppError } = require('../src/auth/errors') as typeof import('../src/auth/errors');

const lab0 = 'https://lab0.test';
const ticketUrl = lab0 + '/kaitech_mobile/kaispace/ticket';
const exchangeUrl = 'https://kaispace.test/api/auth/lab0/exchange';
const roomsUrl = 'https://kaispace.test/api/rooms';
let userId = 1;

async function account() {
  userId += 1;
  return addAccount(lab0, { token: 'device-token', deviceId: 3, userId, partnerId: 7, db: 'lab0', name: 'Ana', login: 'ana' } as never);
}

function stored(id: string) {
  const raw = mockSecure.get(`kaispace.${id}`);
  return raw ? (JSON.parse(raw) as { token: string; baseUrl: string; user: { accountRole: string } }) : null;
}

const paths = () => seen.map((one) => one.method + ' ' + one.path);

async function rejection(promise: Promise<unknown>) {
  try {
    await promise;
  } catch (error) {
    return error as { code: string };
  }
  throw new Error('expected a rejection');
}

beforeEach(() => {
  seen.length = 0;
  answers = {};
});

describe('signing in to KaiSpace once', () => {
  test('a ticket from lab0 becomes a KaiSpace token that the room list uses and the next read reuses', async () => {
    const ana = await account();
    const token = jwt(30 * 86400);
    answers = { [ticketUrl]: [ticket()], [exchangeUrl]: [exchanged('admin', token)], [roomsUrl]: [rooms(), rooms([])] };
    const lobby = await readLobby(ana);
    expect(lobby).toEqual({ rooms: [{ id: 'r1', name: 'Kaitech Office', slug: '123456', playerCount: 3, maxPlayers: 50, ownerName: 'Budi' }], canCreate: true });
    expect(paths()).toEqual(['POST /kaitech_mobile/kaispace/ticket', 'POST /api/auth/lab0/exchange', 'GET /api/rooms']);
    expect(seen[0].auth).toBe('Bearer device-token');
    expect(seen[1].auth).toBeNull();
    expect(seen[1].body).toEqual({ ticket: expect.stringMatching(/^t-/) });
    expect(seen[2].auth).toBe(`Bearer ${token}`);
    expect(stored(ana.id)).toMatchObject({ token, baseUrl: 'https://kaispace.test', user: { accountRole: 'admin' } });
    expect(await readLobby(ana)).toEqual({ rooms: [], canCreate: true });
    expect(paths().slice(3)).toEqual(['GET /api/rooms']);
  });

  test('a member account reads the list but may not create rooms', async () => {
    const ana = await account();
    answers = { [ticketUrl]: [ticket()], [exchangeUrl]: [exchanged('user')], [roomsUrl]: [rooms()] };
    expect((await readLobby(ana)).canCreate).toBe(false);
  });

  test.each([
    ['a client account', { status: 403, body: { error: 'Team only', error_code: 'team_only' } }, 'team_only'],
    ['a server without KaiSpace', { status: 503, body: { error: 'Not configured', error_code: 'kaispace_not_configured' } }, 'kaispace_not_configured'],
    ['a login that is not an email', { status: 409, body: { error: 'Not an email', error_code: 'login_not_email' } }, 'login_not_email'],
  ])('lab0 refusing the ticket for %s stops before KaiSpace', async (_name, refusal, code) => {
    const ana = await account();
    answers = { [ticketUrl]: [refusal as Answer] };
    const error = await rejection(readLobby(ana));
    expect(error).toBeInstanceOf(ApiError);
    expect(error.code).toBe(code);
    expect(paths()).toEqual(['POST /kaitech_mobile/kaispace/ticket']);
    expect(stored(ana.id)).toBeNull();
  });

  test.each([
    [{ status: 401, body: { code: 'invalid_ticket' } }, 'invalid_ticket'],
    [{ status: 401, body: { code: 'ticket_replayed' } }, 'ticket_replayed'],
    [{ status: 401, body: { error: 'Ticket rejected' } }, 'invalid_ticket'],
    [{ status: 403, body: { code: 'account_inactive' } }, 'account_inactive'],
    [{ status: 403, body: {} }, 'account_inactive'],
    [{ status: 403, body: { error: 'No seat', code: 'seat_limit' } }, 'seat_limit'],
    [{ status: 409, body: { error: 'Other workspace', code: 'email_taken' } }, 'email_taken'],
    [{ status: 409, body: { error: 'Linked', code: 'account_linked' } }, 'account_linked'],
    [{ status: 422, body: { error: 'Not an email', code: 'email_invalid' } }, 'email_invalid'],
    [{ status: 503, body: { error: 'Not configured', code: 'lab0_not_configured' } }, 'kaispace_not_configured'],
  ])('KaiSpace refusing the ticket (%j) names the reason and keeps no token', async (refusal, code) => {
    const ana = await account();
    answers = { [ticketUrl]: [ticket()], [exchangeUrl]: [refusal as Answer] };
    expect((await rejection(readLobby(ana))).code).toBe(code);
    expect(stored(ana.id)).toBeNull();
  });

  test('a ticket whose KaiSpace address is not https is refused before it is sent anywhere', async () => {
    const ana = await account();
    answers = { [ticketUrl]: [ticket({ base_url: 'http://kaispace.test' })] };
    expect((await rejection(readLobby(ana))).code).toBe('server');
    expect(paths()).toEqual(['POST /kaitech_mobile/kaispace/ticket']);
  });

  test('two screens asking at once share one ticket', async () => {
    const ana = await account();
    answers = { [ticketUrl]: [ticket()], [exchangeUrl]: [exchanged()] };
    const [a, b] = await Promise.all([kaispaceSession(ana), kaispaceSession(ana)]);
    expect(a).toBe(b);
    expect(paths()).toEqual(['POST /kaitech_mobile/kaispace/ticket', 'POST /api/auth/lab0/exchange']);
  });
});

describe('renewing quietly', () => {
  test('a token close to its expiry is renewed with a new ticket before the list is read', async () => {
    const ana = await account();
    answers = { [ticketUrl]: [ticket(), ticket()], [exchangeUrl]: [exchanged('user', jwt(60)), exchanged('user', jwt(86400))], [roomsUrl]: [rooms()] };
    await kaispaceSession(ana);
    await readLobby(ana);
    expect(paths()).toEqual(['POST /kaitech_mobile/kaispace/ticket', 'POST /api/auth/lab0/exchange', 'POST /kaitech_mobile/kaispace/ticket', 'POST /api/auth/lab0/exchange', 'GET /api/rooms']);
  });

  test.each([
    ['401', { status: 401, body: { error: 'Login first' } }],
    ['403 on a read', { status: 403, body: { error: 'Token invalid' } }],
  ])('a %s answer gets one new ticket and the request again', async (_name, refusal) => {
    const ana = await account();
    const second = jwt(86400);
    answers = { [ticketUrl]: [ticket(), ticket()], [exchangeUrl]: [exchanged(), exchanged('user', second)], [roomsUrl]: [refusal as Answer, rooms()] };
    expect((await readLobby(ana)).rooms).toHaveLength(1);
    expect(seen.at(-1)?.auth).toBe(`Bearer ${second}`);
    expect(stored(ana.id)?.token).toBe(second);
  });

  test('a request refused with a token another request already replaced uses the new token without a second sign-in', async () => {
    const ana = await account();
    const second = jwt(86400);
    answers = { [ticketUrl]: [ticket(), ticket()], [exchangeUrl]: [exchanged(), exchanged('user', second)] };
    const first = await kaispaceSession(ana);
    expect((await kaispaceSession(ana, first.token)).token).toBe(second);
    expect((await kaispaceSession(ana, first.token)).token).toBe(second);
    expect(paths().filter((one) => one.includes('ticket'))).toHaveLength(2);
  });

  test('a token refused again after renewing is reported, not retried in a loop', async () => {
    const ana = await account();
    answers = { [ticketUrl]: [ticket(), ticket()], [exchangeUrl]: [exchanged(), exchanged()], [roomsUrl]: [{ status: 401 }, { status: 401 }] };
    expect((await rejection(readLobby(ana))).code).toBe('kaispace_signed_out');
    expect(paths().filter((one) => one === 'GET /api/rooms')).toHaveLength(2);
  });

  test('a session taken over by another device is not taken back by the 20 second refresh, only when the person asks', async () => {
    const ana = await account();
    answers = { [ticketUrl]: [ticket(), ticket()], [exchangeUrl]: [exchanged(), exchanged()], [roomsUrl]: [{ status: 401, body: { error: 'SESSION_SUPERSEDED' } }, { status: 401, body: { error: 'SESSION_SUPERSEDED' } }, rooms()] };
    expect((await rejection(readLobby(ana))).code).toBe('kaispace_superseded');
    expect(paths().filter((one) => one.includes('ticket'))).toHaveLength(1);
    expect((await readLobby(ana, true)).rooms).toHaveLength(1);
    expect(paths().filter((one) => one.includes('ticket'))).toHaveLength(2);
  });

  test('a refused create is not mistaken for an old token', async () => {
    const ana = await account();
    answers = { [ticketUrl]: [ticket()], [exchangeUrl]: [exchanged()], [roomsUrl]: [{ status: 403, body: { error: 'Admins only' } }] };
    expect((await rejection(createRoom(ana, 'Standup'))).code).toBe('forbidden');
    expect(paths().filter((one) => one.includes('ticket'))).toHaveLength(1);
  });
});

describe('offline and leaving', () => {
  test('offline keeps the KaiSpace token for when the phone is back', async () => {
    const ana = await account();
    answers = { [ticketUrl]: [ticket()], [exchangeUrl]: [exchanged()], [roomsUrl]: [rooms(), 'offline'] };
    await readLobby(ana);
    const error = await rejection(readLobby(ana));
    expect(error).toBeInstanceOf(AppError);
    expect(error.code).toBe('network');
    expect(stored(ana.id)).not.toBeNull();
  });

  test('a lab0 account that the server ended drops its KaiSpace token', async () => {
    const ana = await account();
    answers = { [ticketUrl]: [ticket(), { status: 401, body: {} }], [exchangeUrl]: [exchanged('user', jwt(60))], [roomsUrl]: [] };
    await kaispaceSession(ana);
    expect(stored(ana.id)).not.toBeNull();
    expect((await rejection(kaispaceSession(ana))).code).toBe('sessionEnded');
    expect(stored(ana.id)).toBeNull();
    expect(getSession().expired).toBe(true);
  });

  test('removing the lab0 account removes its KaiSpace token and the next account signs in on its own', async () => {
    const ana = await account();
    answers = { [ticketUrl]: [ticket()], [exchangeUrl]: [exchanged()] };
    await kaispaceSession(ana);
    await removeAccount(ana.id);
    expect(stored(ana.id)).toBeNull();
    const budi = await account();
    answers = { [ticketUrl]: [ticket()], [exchangeUrl]: [exchanged()] };
    await kaispaceSession(budi);
    expect(seen.filter((one) => one.path.endsWith('/ticket')).length).toBe(2);
  });
});
