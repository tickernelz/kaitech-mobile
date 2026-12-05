import type { TFunction } from 'i18next';
import { AppError, type ErrorCode } from './errors';

export type Failure = { code: ErrorCode; retryAfter?: number };

const defaultWaitSeconds = 15 * 60;

export function failureOf(error: unknown): Failure {
  return error instanceof AppError ? { code: error.code, retryAfter: error.retryAfter } : { code: 'unknown' };
}

export function failureText(t: TFunction, failure: Failure): string {
  return t(`errors.${failure.code}`, { minutes: Math.max(1, Math.ceil((failure.retryAfter ?? defaultWaitSeconds) / 60)) });
}
