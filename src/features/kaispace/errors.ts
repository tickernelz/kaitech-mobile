import type { TFunction } from 'i18next';
import { ApiError } from '../../api/odoo';
import { errorKey } from '../../ui/Blocks';

export const kaispaceCodes = [
  'team_only',
  'login_not_email',
  'kaispace_not_configured',
  'account_inactive',
  'seat_limit',
  'email_taken',
  'account_linked',
  'email_invalid',
  'invalid_ticket',
  'ticket_replayed',
  'kaispace_superseded',
  'kaispace_signed_out',
  'forbidden',
  'not_found',
  'rate_limited',
] as const;

export const blockingCodes = new Set<string>([
  'team_only',
  'login_not_email',
  'kaispace_not_configured',
  'account_inactive',
  'seat_limit',
  'email_taken',
  'account_linked',
  'email_invalid',
]);

const known = new Set<string>(kaispaceCodes);

export function kaispaceCode(error: unknown): string | null {
  return error instanceof ApiError && known.has(error.code) ? error.code : null;
}

export function kaispaceError(error: unknown, t: TFunction): string {
  const code = kaispaceCode(error);
  if (code) return t(`kaispace.errors.${code}` as never) as string;
  return t(errorKey(error) as never, { defaultValue: t('errors.unknown') }) as string;
}
