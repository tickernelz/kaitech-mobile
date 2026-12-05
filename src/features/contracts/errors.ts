import type { TFunction } from 'i18next';
import { ApiError } from '../../api/odoo';
import { errorKey } from '../../ui/Blocks';
import { attemptsLeft, retryAfter } from './api';

export const contractCodes = [
  'contract_invalid',
  'contract_not_found',
  'team_only',
  'reason_invalid',
  'contract_locked',
  'already_signed',
  'contract_not_open',
  'consent_required',
  'signature_invalid',
  'deadline_passed',
  'email_missing',
  'otp_too_many',
  'email_failed',
  'challenge_invalid',
  'challenge_not_found',
  'challenge_closed',
  'resend_too_soon',
  'code_invalid',
  'code_wrong',
  'code_expired',
  'code_used',
  'too_many_attempts',
  'file_missing',
] as const;

export const settledCodes = new Set(['contract_not_found', 'contract_locked', 'already_signed', 'contract_not_open', 'deadline_passed']);
export const restartCodes = new Set(['challenge_closed', 'challenge_not_found', 'too_many_attempts', 'code_used']);

const known = new Set<string>(contractCodes);

export function contractError(error: unknown, t: TFunction): string {
  if (error instanceof ApiError && known.has(error.code)) {
    const wait = retryAfter(error);
    return t(`contracts.errors.${error.code}` as never, { minutes: wait ? Math.max(1, Math.ceil(wait / 60)) : 1, seconds: wait ?? 0, attempts: attemptsLeft(error) ?? 0 }) as string;
  }
  return t(errorKey(error) as never, { defaultValue: t('errors.unknown') }) as string;
}
