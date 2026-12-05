import { AppError, type ErrorCode } from './errors';
import { accessAtSignIn, call, grantFrom, headers, type Account } from './oauth';
import { normalizeDatabase, normalizeServer } from './server';
import { addAccount } from './session';
import { deviceName, platform, type ServerChoice } from './signIn';
import { readTrust, saveTrust } from './trust';

export type Endpoint = { origin: string; db: string };

export type TwoFactor = Endpoint & {
  login: string;
  challenge: string;
  method: 'totp' | 'email';
  backupCodes: boolean;
  expiresAt: number;
};

export type PasswordOutcome = { account: Account } | { twoFactor: TwoFactor };

type Body = Record<string, unknown> | null;

const shared: Record<string, ErrorCode> = {
  body_invalid: 'unsupported',
  device_name_invalid: 'unsupported',
  platform_invalid: 'unsupported',
  locale_invalid: 'unsupported',
  origin_refused: 'unsupported',
  account_inactive: 'accountInactive',
  account_no_programme: 'noProgramme',
};

const loginErrors: Record<string, ErrorCode> = {
  ...shared,
  login_missing: 'loginMissing',
  password_missing: 'passwordMissing',
  credentials_invalid: 'credentialsInvalid',
  account_locked: 'accountLocked',
  ip_cooldown: 'tooManyAttempts',
  two_factor_unsupported: 'twoFactorUnsupported',
};

const verifyErrors: Record<string, ErrorCode> = {
  ...shared,
  code_missing: 'codeFormat',
  code_format: 'codeFormat',
  code_invalid: 'codeInvalid',
  backup_code_used: 'backupCodeUsed',
  two_factor_locked: 'twoFactorLocked',
  challenge_unknown: 'challengeExpired',
  challenge_expired: 'challengeExpired',
};

const forgotErrors: Record<string, ErrorCode> = { ...shared, login_missing: 'loginMissing' };

const pairErrors: Record<string, ErrorCode> = {
  ...shared,
  code_missing: 'pairCodeFormat',
  code_unknown: 'pairCodeUnknown',
  code_expired: 'pairCodeExpired',
  code_used: 'pairCodeUsed',
  pair_cooldown: 'tooManyAttempts',
};

export function endpointOf(choice: ServerChoice): Endpoint {
  return { origin: normalizeServer(choice.server), db: normalizeDatabase(choice.database) };
}

function failure(status: number, body: Body, table: Record<string, ErrorCode>): AppError {
  const retry = typeof body?.retry_after === 'number' && body.retry_after > 0 ? body.retry_after : undefined;
  const mapped = typeof body?.error_code === 'string' ? table[body.error_code] : undefined;
  if (mapped) return new AppError(mapped, retry);
  if (status === 429) return new AppError('tooManyAttempts', retry);
  if (status >= 500) return new AppError('server');
  if (status === 404) return new AppError('unsupported');
  return new AppError('unknown');
}

function post(endpoint: Endpoint, path: string, payload: Record<string, unknown>) {
  return call(`${endpoint.origin}${path}`, { method: 'POST', headers: headers(endpoint.db), body: JSON.stringify(payload) });
}

async function enter(origin: string, body: Body, beforeAdd?: () => Promise<void>): Promise<Account> {
  const grant = grantFrom(body);
  await beforeAdd?.();
  return addAccount(origin, grant, await accessAtSignIn(origin, grant));
}

function challengeFrom(endpoint: Endpoint, login: string, value: unknown): TwoFactor | null {
  if (!value || typeof value !== 'object') return null;
  const two = value as Record<string, unknown>;
  if (typeof two.challenge !== 'string' || !two.challenge) throw new AppError('unsupported');
  const seconds = typeof two.expires_in === 'number' && two.expires_in > 0 ? two.expires_in : 300;
  return {
    ...endpoint,
    login,
    challenge: two.challenge,
    method: two.method === 'email' ? 'email' : 'totp',
    backupCodes: two.backup_codes === true,
    expiresAt: Date.now() + seconds * 1000,
  };
}

export async function signInWithPassword(endpoint: Endpoint, login: string, password: string, language: string): Promise<PasswordOutcome> {
  const email = login.trim();
  if (!email) throw new AppError('loginMissing');
  if (!password) throw new AppError('passwordMissing');
  const trust = await readTrust(endpoint.origin, email);
  const { status, body } = await post(endpoint, '/kaitech_mobile/login', {
    login: email,
    password,
    device_name: deviceName(),
    platform: platform(),
    locale: language,
    ...(trust ? { trust_token: trust } : {}),
  });
  if (status !== 200) throw failure(status, body, loginErrors);
  const twoFactor = challengeFrom(endpoint, email, body?.two_factor);
  if (twoFactor) return { twoFactor };
  return { account: await enter(endpoint.origin, body) };
}

export type TwoFactorAnswer = { code: string } | { backupCode: string };

export async function verifyTwoFactor(two: TwoFactor, answer: TwoFactorAnswer, trust: boolean): Promise<Account> {
  const typed = 'code' in answer ? answer.code.replace(/\s/g, '') : answer.backupCode.trim();
  if ('code' in answer ? !/^\d{6}$/.test(typed) : !typed) throw new AppError('codeFormat');
  if (Date.now() >= two.expiresAt) throw new AppError('challengeExpired');
  const { status, body } = await post(two, '/kaitech_mobile/login/verify', {
    challenge: two.challenge,
    ...('code' in answer ? { code: typed } : { backup_code: typed }),
    ...(trust ? { trust: true } : {}),
  });
  if (status !== 200) throw failure(status, body, verifyErrors);
  const token = trust && typeof body?.trust_token === 'string' ? body.trust_token : '';
  return enter(two.origin, body, token ? () => saveTrust(two.origin, two.login, token) : undefined);
}

export async function requestPasswordReset(endpoint: Endpoint, login: string): Promise<void> {
  const email = login.trim();
  if (!email) throw new AppError('loginMissing');
  const { status, body } = await post(endpoint, '/kaitech_mobile/password/forgot', { login: email });
  if (status !== 200 && status !== 202) throw failure(status, body, forgotErrors);
}

const pairUrl = /^(https:\/\/[^/?#]+)\/kaitech_mobile\/pair\/?#(.*)$/i;
const pairAlphabet = /^[0-9A-HJKMNP-TV-Z]{10}$/;

export type PairTarget = Endpoint & { code: string };

export function pairTarget(text: string, fallback: ServerChoice | null): PairTarget {
  const value = text.trim();
  const scanned = pairUrl.exec(value);
  const home = fallback ? endpointOf(fallback) : null;
  let endpoint: Endpoint;
  let code: string;
  if (scanned) {
    const origin = normalizeServer(scanned[1]);
    endpoint = { origin, db: home && home.origin === origin ? home.db : '' };
    code = scanned[2];
  } else {
    if (/^[a-z][a-z0-9+.-]*:/i.test(value)) throw new AppError('pairCodeUnknown');
    if (!home) throw new AppError('linkNotConfigured');
    endpoint = home;
    code = value;
  }
  const compact = code.replace(/[\s-]/g, '').toUpperCase();
  if (!pairAlphabet.test(compact)) throw new AppError(scanned ? 'pairCodeUnknown' : 'pairCodeFormat');
  return { ...endpoint, code: `${compact.slice(0, 5)}-${compact.slice(5)}` };
}

export async function pairPhone(target: PairTarget, language: string): Promise<Account> {
  const { status, body } = await post(target, '/kaitech_mobile/pair', {
    code: target.code,
    device_name: deviceName(),
    platform: platform(),
    locale: language,
  });
  if (status !== 200) throw failure(status, body, pairErrors);
  return enter(target.origin, body);
}

let heldTwoFactor: TwoFactor | null = null;

export function holdTwoFactor(two: TwoFactor | null) {
  heldTwoFactor = two;
}

export function currentTwoFactor(): TwoFactor | null {
  return heldTwoFactor;
}
