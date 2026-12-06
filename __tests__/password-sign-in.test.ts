import type { Account } from '../src/auth/oauth';

const mockSecure = new Map<string, string>();
const mockKv = new Map<string, string>();

jest.mock('expo-secure-store', () => ({
  WHEN_UNLOCKED_THIS_DEVICE_ONLY: 0,
  setItemAsync: async (key: string, value: string) => void mockSecure.set(key, value),
  getItemAsync: async (key: string) => mockSecure.get(key) ?? null,
  deleteItemAsync: async (key: string) => void mockSecure.delete(key),
}));
jest.mock('expo-sqlite/kv-store', () => ({
  getItemSync: (key: string) => mockKv.get(key) ?? null,
  setItemSync: (key: string, value: string) => void mockKv.set(key, value),
  removeItemSync: (key: string) => void mockKv.delete(key),
  getAllKeysSync: () => [...mockKv.keys()],
}));
jest.mock('expo-device', () => ({ deviceName: 'Pixel 8\nDewi', modelName: 'Pixel 8' }));
jest.mock('expo-constants', () => ({ __esModule: true, default: { expoConfig: { extra: {} } } }));
jest.mock('expo-web-browser', () => ({ openAuthSessionAsync: jest.fn() }));
jest.mock('../src/lock/lock', () => ({ resetLock: jest.fn() }));

const { pairPhone, pairTarget, requestPasswordReset, signInWithPassword, verifyTwoFactor } = require('../src/auth/password') as typeof import('../src/auth/password');
const { AppError } = require('../src/auth/errors') as typeof import('../src/auth/errors');
const session = require('../src/auth/session') as typeof import('../src/auth/session');

type Sent = { path: string; body: Record<string, unknown>; headers: Record<string, string> };
const sent: Sent[] = [];
const answers = new Map<string, { status: number; body: unknown }[]>();

const endpoint = { origin: 'https://lab0.kaitech.io', db: 'lab0' };
const preset = { origin: 'https://lab0.kaitech.io', db: 'lab0' };
const device = { access_token: 'tok-1', token_type: 'Bearer', device_id: 41, user_id: 7, partner_id: 9, name: 'Dewi', login: 'dewi@kaitech.example', db: 'lab0', session_seconds: 3600 };

function answer(path: string, status: number, body: unknown) {
  answers.set(path, [...(answers.get(path) ?? []), { status, body }]);
}

beforeAll(() => {
  global.fetch = jest.fn(async (url: string, init: RequestInit) => {
    const path = new URL(url).pathname;
    sent.push({ path, body: init.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : {}, headers: init.headers as Record<string, string> });
    const next = answers.get(path)?.shift() ?? { status: 404, body: {} };
    return { status: next.status, text: async () => JSON.stringify(next.body) } as Response;
  }) as unknown as typeof fetch;
});

beforeEach(async () => {
  sent.length = 0;
  answers.clear();
  for (const account of session.getSession().accounts) await session.removeAccount(account.id);
  mockSecure.clear();
});

async function codeOf(work: () => Promise<unknown>): Promise<{ code: string; retryAfter?: number }> {
  try {
    await work();
  } catch (error) {
    if (error instanceof AppError) return { code: error.code, retryAfter: error.retryAfter };
    throw error;
  }
  throw new Error('expected a failure');
}

function loginCall(): Sent {
  return sent.find((call) => call.path === '/kaitech_mobile/login')!;
}

describe('signInWithPassword', () => {
  it('signs in an account without two-factor and stores its token per account', async () => {
    answer('/kaitech_mobile/login', 200, device);
    const outcome = await signInWithPassword(endpoint, '  dewi@kaitech.example ', 'secret', 'id');
    const account = (outcome as { account: Account }).account;
    expect(account).toMatchObject({ userId: 7, login: 'dewi@kaitech.example', origin: endpoint.origin, db: 'lab0' });
    expect(await session.tokenFor(account.id)).toBe('tok-1');
    expect(session.getSession().activeId).toBe(account.id);
    expect(loginCall().body).toEqual({ login: 'dewi@kaitech.example', password: 'secret', device_name: 'Pixel 8 Dewi', platform: 'ios', locale: 'id' });
    expect(loginCall().headers['X-Odoo-Database']).toBe('lab0');
  });

  it('returns the challenge when the account needs a code, without adding an account', async () => {
    answer('/kaitech_mobile/login', 200, { two_factor: { challenge: 'c'.repeat(43), method: 'email', expires_in: 300, backup_codes: false } });
    const outcome = await signInWithPassword(endpoint, 'dewi@kaitech.example', 'secret', 'en');
    expect(outcome).toEqual({
      twoFactor: expect.objectContaining({ challenge: 'c'.repeat(43), method: 'email', backupCodes: false, login: 'dewi@kaitech.example', origin: endpoint.origin }),
    });
    expect(session.getSession().accounts).toHaveLength(0);
  });

  it.each([
    [401, { error: 'invalid_grant', error_code: 'credentials_invalid' }, 'credentialsInvalid', undefined],
    [429, { error: 'too_many_attempts', error_code: 'account_locked', retry_after: 840 }, 'accountLocked', 840],
    [429, { error: 'too_many_attempts', error_code: 'ip_cooldown', retry_after: 60 }, 'tooManyAttempts', 60],
    [403, { error: 'access_denied', error_code: 'account_no_programme' }, 'noProgramme', undefined],
    [403, { error: 'access_denied', error_code: 'two_factor_unsupported' }, 'twoFactorUnsupported', undefined],
    [404, {}, 'unsupported', undefined],
    [502, {}, 'server', undefined],
  ])('turns a %p %p answer into %p', async (status, body, code, retryAfter) => {
    answer('/kaitech_mobile/login', status, body);
    expect(await codeOf(() => signInWithPassword(endpoint, 'dewi@kaitech.example', 'wrong', 'id'))).toEqual({ code, retryAfter });
    expect(session.getSession().accounts).toHaveLength(0);
  });

  it('asks for the missing field before calling the server', async () => {
    expect((await codeOf(() => signInWithPassword(endpoint, '   ', 'secret', 'id'))).code).toBe('loginMissing');
    expect((await codeOf(() => signInWithPassword(endpoint, 'dewi@kaitech.example', '', 'id'))).code).toBe('passwordMissing');
    expect(sent).toHaveLength(0);
  });

  it('reports a dead connection as a network failure', async () => {
    (global.fetch as jest.Mock).mockImplementationOnce(async () => {
      throw new TypeError('Network request failed');
    });
    expect((await codeOf(() => signInWithPassword(endpoint, 'dewi@kaitech.example', 'secret', 'id'))).code).toBe('network');
  });
});

describe('verifyTwoFactor', () => {
  const two = { ...endpoint, login: 'Dewi@Kaitech.example', challenge: 'ch', method: 'totp' as const, backupCodes: true, expiresAt: Date.now() + 60_000 };

  it('keeps the trust token for this login and sends it on the next sign-in', async () => {
    answer('/kaitech_mobile/login/verify', 200, { ...device, trust_token: 'trust-1', trusted_until: '2027-01-04 10:00:00' });
    await verifyTwoFactor(two, { code: ' 123 456 ' }, true);
    expect(sent[0].body).toEqual({ challenge: 'ch', code: '123456', trust: true });

    answer('/kaitech_mobile/login', 200, device);
    await signInWithPassword(endpoint, 'dewi@kaitech.example', 'secret', 'id');
    expect(loginCall().body.trust_token).toBe('trust-1');
  });

  it('drops the trust token when the account is removed from the phone', async () => {
    answer('/kaitech_mobile/login/verify', 200, { ...device, trust_token: 'trust-1' });
    const account = await verifyTwoFactor(two, { code: '123456' }, true);
    await session.signOut(account.id);
    answer('/kaitech_mobile/login', 200, device);
    await signInWithPassword(endpoint, 'dewi@kaitech.example', 'secret', 'id');
    expect(loginCall().body.trust_token).toBeUndefined();
  });

  it('drops the trust token on sign-out even when no sign-in screen module was loaded', async () => {
    let isolated!: typeof import('../src/auth/session');
    jest.isolateModules(() => {
      isolated = require('../src/auth/session') as typeof import('../src/auth/session');
    });
    const account = await isolated.addAccount(endpoint.origin, { token: 't', deviceId: 5, userId: 7, partnerId: 9, db: 'lab0', name: 'Dewi', login: 'dewi@kaitech.example' });
    await isolated.saveTrust(endpoint.origin, 'Dewi@Kaitech.example ', 'trust-2');
    await isolated.signOut(account.id);
    expect(await isolated.readTrust(endpoint.origin, 'dewi@kaitech.example')).toBeNull();
  });

  it('sends a backup code and does not keep a token without trust', async () => {
    answer('/kaitech_mobile/login/verify', 200, { ...device, trust_token: 'ignored' });
    await verifyTwoFactor(two, { backupCode: 'abcd-efgh-jkmn' }, false);
    expect(sent[0].body).toEqual({ challenge: 'ch', backup_code: 'abcd-efgh-jkmn' });
    answer('/kaitech_mobile/login', 200, device);
    await signInWithPassword(endpoint, 'dewi@kaitech.example', 'secret', 'id');
    expect(loginCall().body.trust_token).toBeUndefined();
  });

  it.each([
    [401, { error_code: 'code_invalid' }, 'codeInvalid'],
    [401, { error_code: 'backup_code_used' }, 'backupCodeUsed'],
    [429, { error_code: 'two_factor_locked', retry_after: 3000 }, 'twoFactorLocked'],
    [400, { error_code: 'challenge_expired' }, 'challengeExpired'],
    [400, { error_code: 'challenge_unknown' }, 'challengeExpired'],
  ])('turns a %p %p answer into %p and adds no account', async (status, body, code) => {
    answer('/kaitech_mobile/login/verify', status, body);
    expect((await codeOf(() => verifyTwoFactor(two, { code: '123456' }, false))).code).toBe(code);
    expect(session.getSession().accounts).toHaveLength(0);
  });

  it('refuses a short code and an expired challenge before calling the server', async () => {
    expect((await codeOf(() => verifyTwoFactor(two, { code: '12345' }, false))).code).toBe('codeFormat');
    expect((await codeOf(() => verifyTwoFactor({ ...two, expiresAt: Date.now() - 1 }, { code: '123456' }, false))).code).toBe('challengeExpired');
    expect(sent).toHaveLength(0);
  });
});

describe('requestPasswordReset', () => {
  it('accepts the server answer that never says whether the email exists', async () => {
    answer('/kaitech_mobile/password/forgot', 202, { sent: true });
    await requestPasswordReset(endpoint, ' dewi@kaitech.example ');
    expect(sent[0].body).toEqual({ login: 'dewi@kaitech.example' });
  });

  it('asks for the email before calling the server', async () => {
    expect((await codeOf(() => requestPasswordReset(endpoint, ''))).code).toBe('loginMissing');
    expect(sent).toHaveLength(0);
  });
});

describe('pairTarget', () => {
  it('reads the code after # from the scanned link and uses the build database on the same server', () => {
    expect(pairTarget('https://lab0.kaitech.io/kaitech_mobile/pair#abcde-fghjk', preset)).toEqual({ origin: 'https://lab0.kaitech.io', db: 'lab0', code: 'ABCDE-FGHJK' });
  });


  it('takes a typed code with spaces and lower case for the build server', () => {
    expect(pairTarget(' abcde fghjk ', preset)).toEqual({ origin: 'https://lab0.kaitech.io', db: 'lab0', code: 'ABCDE-FGHJK' });
  });

  it.each([
    ['ABCDE-FGHJ', 'pairCodeFormat'],
    ['ABCDE-FGHJI', 'pairCodeFormat'],
    ['https://example.com/menu', 'pairCodeUnknown'],
    ['https://erp.example.com/kaitech_mobile/pair#ABCDEFGHJK', 'pairCodeUnknown'],
    ['http://lab0.kaitech.io/kaitech_mobile/pair#ABCDEFGHJK', 'pairCodeUnknown'],
    ['https://lab0.kaitech.io/kaitech_mobile/pair#SHORT', 'pairCodeUnknown'],
  ])('refuses %p with %p', (text, code) => {
    let caught: unknown;
    try {
      pairTarget(text, preset);
    } catch (error) {
      caught = error;
    }
    expect(caught).toBeInstanceOf(AppError);
    expect((caught as InstanceType<typeof AppError>).code).toBe(code);
  });
});

describe('pairPhone', () => {
  it('adds the account the code belongs to', async () => {
    answer('/kaitech_mobile/pair', 200, device);
    const account = await pairPhone(pairTarget('ABCDE-FGHJK', preset), 'en');
    expect(sent[0].body).toEqual({ code: 'ABCDE-FGHJK', device_name: 'Pixel 8 Dewi', platform: 'ios', locale: 'en' });
    expect(session.getSession().activeId).toBe(account.id);
  });

  it.each([
    [400, { error_code: 'code_used' }, 'pairCodeUsed'],
    [400, { error_code: 'code_expired' }, 'pairCodeExpired'],
    [400, { error_code: 'code_unknown' }, 'pairCodeUnknown'],
    [429, { error_code: 'pair_cooldown', retry_after: 600 }, 'tooManyAttempts'],
  ])('turns a %p %p answer into %p', async (status, body, code) => {
    answer('/kaitech_mobile/pair', status, body);
    expect((await codeOf(() => pairPhone(pairTarget('ABCDE-FGHJK', preset), 'id'))).code).toBe(code);
    expect(session.getSession().accounts).toHaveLength(0);
  });
});
