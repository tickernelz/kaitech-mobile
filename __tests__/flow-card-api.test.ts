import { awaiting, importDeadlineMs, lock, pressCard, readCard } from '../src/features/flow/api';

const mockCall = jest.fn();

jest.mock('expo-sqlite/kv-store', () => ({ __esModule: true, default: { getItemSync: () => null, setItemSync: () => undefined, removeItemSync: () => undefined } }));
jest.mock('../src/auth/oauth', () => ({ call: (...args: unknown[]) => mockCall(...args), headers: (db: string, token: string) => ({ db, token }) }));
jest.mock('../src/auth/session', () => ({ tokenFor: () => Promise.resolve('token'), markExpired: jest.fn(), onAccountForgotten: () => undefined }));

const account = { id: 'acc-1', origin: 'https://erp.example.com', db: 'lab0' } as never;
const card = { id: 12, kind: 'import', state: 'applied', may: {}, import: { sources: [], pages: [], read: [], warnings: [], flows: [] } };

beforeEach(() => mockCall.mockReset());

test('a card press posts the act with latest and waits past a long import', async () => {
  mockCall.mockResolvedValue({ status: 200, body: { card } });
  const answer = await pressCard(account, 12, 'apply', true);
  expect(answer.kind).toBe('import');
  const [url, init, deadline] = mockCall.mock.calls[0];
  expect(url).toBe('https://erp.example.com/kaitech_mobile/flow/card/12/apply');
  expect(JSON.parse(init.body)).toEqual({ latest: true });
  expect(deadline).toBe(importDeadlineMs);
  expect(deadline).toBeGreaterThan(160_000);
});

test('a refused press keeps the server code', async () => {
  mockCall.mockResolvedValue({ status: 403, body: { error_code: 'not_allowed' } });
  await expect(pressCard(account, 12, 'lock', false)).rejects.toMatchObject({ code: 'not_allowed', status: 403 });
});

test('an answer without a card is a server fault, not an empty card', async () => {
  mockCall.mockResolvedValue({ status: 200, body: { card: { id: 12, kind: 'poster' } } });
  await expect(readCard(account, 12)).rejects.toMatchObject({ code: 'server' });
});

test('a lock answer names why it did not lock, and an unknown refusal stays an error', async () => {
  const signer = { name: 'Ibu Sponsor', role: 'Program Sponsor', date: '2026-12-08' };
  const answers: [number, string, string][] = [
    [403, 'not_approver', 'not_approver'],
    [409, 'flow_locked', 'locked'],
    [409, 'stale_version', 'stale'],
    [404, 'flow_not_found', 'gone'],
  ];
  for (const [status, code, kind] of answers) {
    mockCall.mockResolvedValueOnce({ status, body: { error_code: code, version: 152 } });
    await expect(lock(account, 99, 151, signer)).resolves.toEqual({ kind });
  }
  const [url, init] = mockCall.mock.calls[0];
  expect(url).toBe('https://erp.example.com/kaitech_mobile/flow/99/lock');
  expect(JSON.parse(init.body)).toEqual({ base_version: 151, name: 'Ibu Sponsor', role_label: 'Program Sponsor', date: '2026-12-08' });
  mockCall.mockResolvedValueOnce({ status: 403, body: { error_code: 'not_allowed' } });
  await expect(lock(account, 99, 151, signer)).rejects.toMatchObject({ code: 'not_allowed', status: 403 });
});

test('the awaiting list reads from its own route', async () => {
  mockCall.mockResolvedValue({ status: 200, body: { flows: [] } });
  await expect(awaiting(account)).resolves.toEqual([]);
  expect(mockCall.mock.calls[0][0]).toBe('https://erp.example.com/kaitech_mobile/flow/awaiting');
});
