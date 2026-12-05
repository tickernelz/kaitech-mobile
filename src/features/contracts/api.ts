import { ApiError, bearer, bearerHeaders } from '../../api/odoo';
import type { Account } from '../../auth/oauth';

export type ContractStatus = 'to_sign' | 'revision_requested' | 'active' | 'ended' | 'cancelled';
export type ContractKind = 'pkwt' | 'nda' | 'offer_letter' | 'addendum';

export type ContractSummary = {
  id: number;
  number: string;
  kind: ContractKind | null;
  kindLabel: string;
  status: ContractStatus;
  version: number;
  signDeadline: string | null;
  statusDate: string | null;
  dateStart: string | null;
  dateEnd: string | null;
};

export type Clause = { id: number; number: number; title: string; body: string };
export type Party = { side: 'first' | 'second'; label: string; name: string; title: string | null; state: 'approved' | 'pending' | 'signed'; at: string | null };

export type Contract = ContractSummary & {
  title: string | null;
  clauses: Clause[];
  parties: Party[];
  revision: { reason: string; requestedAt: string | null } | null;
  may: { sign: boolean; requestRevision: boolean };
  consentText: string;
  emailMasked: string | null;
  files: { signedPdf: string | null; auditPdf: string | null };
};

export type ContractList = { needsAction: ContractSummary[]; history: ContractSummary[]; visibilityNote: string };

export type Challenge = { id: number; emailMasked: string; expiresAt: string | null; resendAfter: string | null; length: number };

export const listPath = 'contracts.list';
export const reasonMin = 5;
export const reasonMax = 1000;
export const codeLength = 6;
export const maxSignatureBytes = 512 * 1024;

const base = '/kaitech_mobile/contracts';
const statuses: readonly ContractStatus[] = ['to_sign', 'revision_requested', 'active', 'ended', 'cancelled'];
const kinds: readonly ContractKind[] = ['pkwt', 'nda', 'offer_letter', 'addendum'];

type Raw = Record<string, unknown>;

const text = (value: unknown): string => (typeof value === 'string' ? value : '');
const textOrNull = (value: unknown): string | null => (typeof value === 'string' && value ? value : null);
const record = (value: unknown): Raw | null => (value && typeof value === 'object' && !Array.isArray(value) ? (value as Raw) : null);

export function detailPath(id: number): string {
  return `contracts.detail.${id}`;
}

export function summaryFrom(raw: unknown): ContractSummary | null {
  const row = record(raw);
  if (!row || typeof row.id !== 'number' || !statuses.includes(row.status as ContractStatus)) return null;
  return {
    id: row.id,
    number: text(row.number),
    kind: kinds.includes(row.kind as ContractKind) ? (row.kind as ContractKind) : null,
    kindLabel: text(row.kind_label),
    status: row.status as ContractStatus,
    version: typeof row.version === 'number' ? row.version : 1,
    signDeadline: textOrNull(row.sign_deadline),
    statusDate: textOrNull(row.status_date),
    dateStart: textOrNull(row.date_start),
    dateEnd: textOrNull(row.date_end),
  };
}

function summaries(raw: unknown): ContractSummary[] {
  return Array.isArray(raw) ? raw.map(summaryFrom).filter((row): row is ContractSummary => row !== null) : [];
}

export function listFrom(raw: unknown): ContractList {
  const body = record(raw);
  return { needsAction: summaries(body?.needs_action), history: summaries(body?.history), visibilityNote: text(body?.visibility_note) };
}

function partyFrom(raw: unknown): Party | null {
  const row = record(raw);
  if (!row || (row.side !== 'first' && row.side !== 'second')) return null;
  const state = row.state === 'approved' || row.state === 'signed' ? row.state : 'pending';
  return { side: row.side, label: text(row.label), name: text(row.name), title: textOrNull(row.title), state, at: textOrNull(row.at) };
}

export function contractFrom(raw: unknown): Contract {
  const row = record(record(raw)?.contract);
  const summary = summaryFrom(row);
  if (!row || !summary) throw new ApiError('contract_invalid', 200);
  const clauses = Array.isArray(row.clauses)
    ? row.clauses.flatMap((one): Clause[] => {
        const clause = record(one);
        return clause && typeof clause.id === 'number' ? [{ id: clause.id, number: typeof clause.number === 'number' ? clause.number : 0, title: text(clause.title), body: text(clause.body) }] : [];
      })
    : [];
  const revision = record(row.revision);
  const may = record(row.may);
  const files = record(row.files);
  return {
    ...summary,
    title: textOrNull(row.title),
    clauses,
    parties: Array.isArray(row.parties) ? row.parties.map(partyFrom).filter((one): one is Party => one !== null) : [],
    revision: revision ? { reason: text(revision.reason), requestedAt: textOrNull(revision.requested_at) } : null,
    may: { sign: may?.sign === true, requestRevision: may?.request_revision === true },
    consentText: text(row.consent_text),
    emailMasked: textOrNull(row.email_masked),
    files: { signedPdf: textOrNull(files?.signed_pdf), auditPdf: textOrNull(files?.audit_pdf) },
  };
}

export function challengeFrom(raw: unknown): Challenge {
  const row = record(record(raw)?.challenge);
  if (!row || typeof row.id !== 'number') throw new ApiError('challenge_invalid', 200);
  return { id: row.id, emailMasked: text(row.email_masked), expiresAt: textOrNull(row.expires_at), resendAfter: textOrNull(row.resend_after), length: typeof row.length === 'number' ? row.length : codeLength };
}

export async function readList(account: Account): Promise<ContractList> {
  return listFrom(await bearer(account, base));
}

export async function readContract(account: Account, id: number): Promise<Contract> {
  return contractFrom(await bearer(account, `${base}/${id}`));
}

export async function requestRevision(account: Account, id: number, reason: string): Promise<Contract> {
  return contractFrom(await bearer(account, `${base}/${id}/revision`, { method: 'POST', body: { reason } }));
}

export async function startSigning(account: Account, id: number, signature: string): Promise<Challenge> {
  return challengeFrom(await bearer(account, `${base}/${id}/sign`, { method: 'POST', body: { consent: true, signature } }));
}

export async function resendCode(account: Account, id: number, challenge: number): Promise<Challenge> {
  return challengeFrom(await bearer(account, `${base}/${id}/sign/resend`, { method: 'POST', body: { challenge_id: challenge } }));
}

export async function confirmCode(account: Account, id: number, challenge: number, code: string): Promise<Contract> {
  return contractFrom(await bearer(account, `${base}/${id}/sign/confirm`, { method: 'POST', body: { challenge_id: challenge, code } }));
}

export function fileSource(account: Account, path: string) {
  return { url: `${account.origin}${path}`, headers: () => bearerHeaders(account) };
}

export function retryAfter(error: unknown): number | null {
  const value = error instanceof ApiError ? error.body?.retry_after : undefined;
  return typeof value === 'number' && value > 0 ? value : null;
}

export function attemptsLeft(error: unknown): number | null {
  const value = error instanceof ApiError ? error.body?.attempts_left : undefined;
  return typeof value === 'number' ? value : null;
}
