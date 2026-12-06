import * as SecureStore from 'expo-secure-store';
import { ApiError, bearer } from '../../api/odoo';
import { AppError } from '../../auth/errors';
import { call, type Account } from '../../auth/oauth';
import { onAccountForgotten } from '../../auth/session';

export type KaiUser = { id: string; displayName: string; accountRole: string };
export type KaiSession = { token: string; baseUrl: string; user: KaiUser; expiresAt: number | null };
export type KaiInit = { method?: 'GET' | 'POST'; body?: unknown };

export const ticketPath = '/kaitech_mobile/kaispace/ticket';
export const exchangePath = '/api/auth/lab0/exchange';
export const superseded = 'SESSION_SUPERSEDED';
export const renewBeforeMs = 5 * 60_000;

const secure = { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY };
const exchangeCodes = new Set(['invalid_ticket', 'ticket_replayed', 'account_inactive', 'seat_limit', 'email_taken', 'account_linked', 'email_invalid']);
const held = new Map<string, KaiSession>();
const signingIn = new Map<string, Promise<KaiSession>>();
const generations = new Map<string, number>();

type Raw = Record<string, unknown>;

function storeKey(accountId: string): string {
  return `kaispace.${accountId}`;
}

function generationOf(accountId: string): number {
  return generations.get(accountId) ?? 0;
}

function text(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

export function expiryOf(token: string): number | null {
  const part = token.split('.')[1];
  if (!part) return null;
  try {
    const padded = part.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(part.length / 4) * 4, '=');
    const claims: unknown = JSON.parse(atob(padded));
    const exp = claims && typeof claims === 'object' ? (claims as Raw).exp : undefined;
    return typeof exp === 'number' && Number.isFinite(exp) ? exp * 1000 : null;
  } catch {
    return null;
  }
}

export function baseUrlFrom(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim().replace(/\/+$/, '');
  return /^https:\/\/[^\s/?#]+(\/[^\s?#]*)?$/i.test(trimmed) ? trimmed : null;
}

export function userFrom(value: unknown): KaiUser | null {
  const raw = value && typeof value === 'object' && !Array.isArray(value) ? (value as Raw) : null;
  if (!raw || typeof raw.id !== 'string' || !raw.id) return null;
  return { id: raw.id, displayName: text(raw.displayName) || text(raw.email), accountRole: text(raw.accountRole) || 'user' };
}

function sessionFrom(raw: unknown): KaiSession | null {
  const row = raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Raw) : null;
  const user = userFrom(row?.user);
  const baseUrl = baseUrlFrom(row?.baseUrl);
  if (!row || typeof row.token !== 'string' || !row.token || !user || !baseUrl) return null;
  return { token: row.token, baseUrl, user, expiresAt: typeof row.expiresAt === 'number' ? row.expiresAt : null };
}

function fresh(session: KaiSession, now = Date.now()): boolean {
  return session.expiresAt === null || session.expiresAt - renewBeforeMs > now;
}

async function stored(accountId: string): Promise<KaiSession | null> {
  const known = held.get(accountId);
  if (known) return known;
  const generation = generationOf(accountId);
  let raw: string | null = null;
  try {
    raw = await SecureStore.getItemAsync(storeKey(accountId), secure);
  } catch {
    return null;
  }
  if (!raw || generation !== generationOf(accountId)) return null;
  try {
    const session = sessionFrom(JSON.parse(raw));
    if (session) held.set(accountId, session);
    return session;
  } catch {
    return null;
  }
}

export async function forgetKaispace(accountId: string): Promise<void> {
  generations.set(accountId, generationOf(accountId) + 1);
  held.delete(accountId);
  signingIn.delete(accountId);
  await SecureStore.deleteItemAsync(storeKey(accountId), secure).catch(() => undefined);
}

export function kaispaceRefused(status: number, body: Raw | null): ApiError {
  const named = text(body?.code) || text(body?.error_code) || text(body?.error);
  if (exchangeCodes.has(named)) return new ApiError(named, status);
  if (named === superseded) return new ApiError('kaispace_superseded', status);
  if (named === 'lab0_not_configured') return new ApiError('kaispace_not_configured', status);
  if (status === 401) return new ApiError('kaispace_signed_out', status);
  if (status === 403) return new ApiError('forbidden', status);
  if (status === 404) return new ApiError('not_found', status);
  if (status === 429) return new ApiError('rate_limited', status);
  return new ApiError(status >= 500 ? 'server' : 'unknown', status);
}

async function exchange(account: Account): Promise<KaiSession> {
  let ticket: Raw;
  try {
    ticket = await bearer<Raw>(account, ticketPath, { method: 'POST', body: {} });
  } catch (error) {
    if (error instanceof AppError && error.code === 'sessionEnded') await forgetKaispace(account.id);
    throw error;
  }
  const baseUrl = baseUrlFrom(ticket?.base_url);
  if (typeof ticket?.ticket !== 'string' || !ticket.ticket || !baseUrl) throw new ApiError('server', 200);
  const answer = await call(`${baseUrl}${exchangePath}`, {
    method: 'POST',
    credentials: 'omit',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify({ ticket: ticket.ticket }),
  });
  if (answer.status !== 200) {
    const refused = kaispaceRefused(answer.status, answer.body);
    const code = refused.code === 'kaispace_signed_out' ? 'invalid_ticket' : refused.code === 'forbidden' ? 'account_inactive' : refused.code;
    if (code === 'account_inactive') await forgetKaispace(account.id);
    throw code === refused.code ? refused : new ApiError(code, answer.status);
  }
  const user = userFrom(answer.body?.user);
  const token = answer.body?.token;
  if (typeof token !== 'string' || !token || !user) throw new ApiError('server', answer.status);
  return { token, baseUrl, user, expiresAt: expiryOf(token) };
}

function signIn(account: Account): Promise<KaiSession> {
  const running = signingIn.get(account.id);
  if (running) return running;
  const generation = generationOf(account.id);
  const attempt = exchange(account)
    .then(async (session) => {
      if (generation !== generationOf(account.id)) throw new AppError('sessionEnded');
      held.set(account.id, session);
      await SecureStore.setItemAsync(storeKey(account.id), JSON.stringify(session), secure);
      return session;
    })
    .finally(() => {
      if (signingIn.get(account.id) === attempt) signingIn.delete(account.id);
    });
  signingIn.set(account.id, attempt);
  return attempt;
}

export async function kaispaceSession(account: Account, refusedToken?: string): Promise<KaiSession> {
  const known = await stored(account.id);
  if (known && fresh(known) && known.token !== refusedToken) return known;
  return signIn(account);
}

function renewable(status: number, body: Raw | null, init: KaiInit, interactive: boolean): boolean {
  if (status === 401) return text(body?.error) !== superseded || interactive;
  return status === 403 && (init.method ?? 'GET') === 'GET';
}

async function send(session: KaiSession, path: string, init: KaiInit) {
  return call(`${session.baseUrl}${path}`, {
    method: init.method ?? 'GET',
    credentials: 'omit',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json', Authorization: `Bearer ${session.token}` },
    ...(init.body === undefined ? {} : { body: JSON.stringify(init.body) }),
  });
}

export async function kaispaceRequest<T>(account: Account, path: string, init: KaiInit = {}, interactive = false): Promise<T> {
  let session = await kaispaceSession(account);
  let answer = await send(session, path, init);
  if (renewable(answer.status, answer.body, init, interactive)) {
    session = await kaispaceSession(account, session.token);
    answer = await send(session, path, init);
  }
  if (answer.status >= 200 && answer.status < 300) return answer.body as T;
  throw kaispaceRefused(answer.status, answer.body);
}

onAccountForgotten((accountId) => void forgetKaispace(accountId));
