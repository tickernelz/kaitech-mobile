import type { Account } from '../src/auth/oauth';
import { ApiError } from '../src/api/odoo';
import { addresses, allowAutomation, attachmentHeaders, badAddress, connect, sendKey, syncNow, threads } from '../src/features/email/api';

jest.mock('../src/auth/session', () => ({
  markExpired: jest.fn(),
  onAccountForgotten: () => undefined,
  tokenFor: async () => 'device-token',
}));
jest.mock('../src/i18n', () => ({ __esModule: true, default: { language: 'id' } }));

const account: Account = { id: 'u2_test', origin: 'https://erp.example.com', db: 'erp', userId: 2, partnerId: 3, deviceId: 4, name: 'Tester', login: 'tester', signedInAt: 0 };

type Call = { url: string; init: RequestInit };

function serve(status: number, body: unknown) {
  const calls: Call[] = [];
  global.fetch = jest.fn(async (url: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(url), init: init ?? {} });
    return new Response(JSON.stringify(body), { status });
  }) as typeof fetch;
  return calls;
}

const box = { id: 12, email: 'dewi@kaitech.io', sync: { state: 'syncing' } };

describe('email API', () => {
  it('connects with the trimmed address and the password as typed, through the bearer token', async () => {
    const calls = serve(200, { mailbox: box });
    await expect(connect(account, '  dewi@kaitech.io ', ' pass word ')).resolves.toEqual(box);
    expect(calls[0].url).toBe('https://erp.example.com/kaitech_mobile/email/connect');
    expect(calls[0].init.method).toBe('POST');
    expect(JSON.parse(String(calls[0].init.body))).toEqual({ email: 'dewi@kaitech.io', password: ' pass word ' });
    expect((calls[0].init.headers as Record<string, string>).Authorization).toBe('Bearer device-token');
  });

  it('treats the 202 of a sync request as success', async () => {
    serve(202, { mailbox: box });
    await expect(syncNow(account, 12)).resolves.toEqual(box);
  });

  it('sends the automation switch as PUT', async () => {
    const calls = serve(200, { mailbox: box });
    await allowAutomation(account, 12, true);
    expect(calls[0].url).toBe('https://erp.example.com/kaitech_mobile/email/12/automation');
    expect(calls[0].init.method).toBe('PUT');
    expect(JSON.parse(String(calls[0].init.body))).toEqual({ allowed: true });
  });

  it('carries the server code and the cooldown wait of a refused sign-in', async () => {
    serve(429, { error: 'cooldown', error_code: 'email_login_cooldown', retry_after: 240 });
    const refused = await connect(account, 'dewi@kaitech.io', 'x').catch((error: unknown) => error);
    expect(refused).toBeInstanceOf(ApiError);
    expect(refused).toMatchObject({ code: 'email_login_cooldown', status: 429, body: { retry_after: 240 } });
    serve(400, { error: 'login', error_code: 'email_login_failed' });
    await expect(connect(account, 'dewi@kaitech.io', 'x')).rejects.toMatchObject({ code: 'email_login_failed', status: 400 });
  });

  it('asks for a page of threads with the filter, the search only when typed, and the offset', async () => {
    const calls = serve(200, { total: 0, offset: 30, threads: [], counts: { unread: 0 } });
    await threads(account, 12, 'unread', '  invoice ', 30);
    expect(calls[0].url).toBe('https://erp.example.com/kaitech_mobile/email/12/threads?filter=unread&q=invoice&offset=30&limit=30');
    await threads(account, 12, 'all', '   ');
    expect(calls[1].url).toBe('https://erp.example.com/kaitech_mobile/email/12/threads?filter=all&offset=0&limit=30');
  });

  it('downloads attachments with the bearer token but no JSON content type', async () => {
    const headers = await attachmentHeaders(account);
    expect(headers.Authorization).toBe('Bearer device-token');
    expect(headers['X-Odoo-Database']).toBe('erp');
    expect(headers['Content-Type']).toBeUndefined();
  });

  it('splits typed recipients and names the first address that is not one', () => {
    expect(addresses('ayu@warehouse.example, budi@kaitech.io;  sari@kaitech.io ')).toEqual(['ayu@warehouse.example', 'budi@kaitech.io', 'sari@kaitech.io']);
    expect(addresses('  ')).toEqual([]);
    expect(badAddress(['ayu@warehouse.example', 'budi'])).toBe('budi');
    expect(badAddress(['ayu@warehouse.example'])).toBeNull();
  });

  it('makes send keys the server accepts', () => {
    for (let index = 0; index < 20; index += 1) expect(sendKey()).toMatch(/^[A-Za-z0-9-]{16,64}$/);
    expect(sendKey()).not.toBe(sendKey());
  });
});
