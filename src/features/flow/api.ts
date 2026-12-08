import { ApiError, bearer } from '../../api/odoo';
import { AppError } from '../../auth/errors';
import { call, headers, type Account } from '../../auth/oauth';
import { markExpired, tokenFor } from '../../auth/session';
import { cardFrom, type CardAct, type FlowCard } from './card';
import { awaitingFrom, docOf, flowFrom, streamsFrom, versionsFrom, type AwaitingFlow, type FlowDoc, type Streams, type Version } from './model';
import { answerFrom, conflictsFrom, wireOps, type Conflict, type Op, type SaveAnswer } from './ops';

export type Imported = { flows: { id: number; code: string; title: string }[]; warnings: string[] };

const base = '/kaitech_mobile/flow';

type Raw = Record<string, unknown>;

function bodyOf(value: unknown): Raw | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value) ? (value as Raw) : null;
}

async function tokenOf(account: Account): Promise<string> {
  const token = await tokenFor(account.id);
  if (!token) {
    markExpired(account.id);
    throw new AppError('sessionEnded');
  }
  return token;
}

export type Post = { ok: true; body: Raw } | { ok: false; code: string; status: number; body: Raw | null };



export const importDeadlineMs = 200_000;

async function post(account: Account, path: string, payload: unknown, deadlineMs?: number): Promise<Post> {
  let answer: { status: number; body: unknown };
  try {
    answer = await call(
      `${account.origin}${path}`,
      {
        method: 'POST',
        credentials: 'omit',
        headers: headers(account.db, await tokenOf(account)),
        body: JSON.stringify(payload),
      },
      deadlineMs,
    );
  } catch {
    throw new AppError('network');
  }
  if (answer.status === 401) {
    markExpired(account.id);
    throw new AppError('sessionEnded');
  }
  const body = bodyOf(answer.body);
  if (answer.status === 200) return { ok: true, body: body ?? {} };
  const code = body && typeof body.error_code === 'string' ? body.error_code : answer.status >= 500 ? 'server' : 'unknown';
  return { ok: false, code, status: answer.status, body };
}

export async function streams(account: Account): Promise<Streams> {
  return streamsFrom(await bearer<unknown>(account, `${base}/streams`));
}

export async function document(account: Account, id: number, version?: number): Promise<FlowDoc> {
  return flowFrom(await bearer<unknown>(account, `${base}/${id}`, version === undefined ? {} : { query: { version } }));
}

export type SaveResult = { kind: 'ok'; answer: SaveAnswer } | { kind: 'conflict'; answer: SaveAnswer } | { kind: 'locked' } | { kind: 'stale' };

export async function save(account: Account, id: number, baseVersion: number, ops: Op[]): Promise<SaveResult> {
  const answer = await post(account, `${base}/${id}/ops`, { base_version: baseVersion, ops: wireOps(ops) });
  if (answer.ok) return { kind: 'ok', answer: answerFrom(answer.body) };
  if (answer.code === 'conflict' && answer.body) return { kind: 'conflict', answer: answerFrom({ ...answer.body, version: answer.body.version }) };
  if (answer.code === 'flow_locked') return { kind: 'locked' };
  if (answer.code === 'stale_version') return { kind: 'stale' };
  throw new ApiError(answer.code, answer.status, typeof answer.body?.message === 'string' ? answer.body.message : null);
}

export async function create(account: Account, programmeId: number, code: string, title: string): Promise<FlowDoc> {
  const answer = await post(account, base, { programme_id: programmeId, code, title });
  if (!answer.ok) throw new ApiError(answer.code, answer.status, typeof answer.body?.message === 'string' ? answer.body.message : null);
  return flowFrom(docOf(answer.body));
}

export type LockResult = { kind: 'ok'; doc: FlowDoc } | { kind: 'not_approver' } | { kind: 'stale' } | { kind: 'locked' } | { kind: 'gone' };

export type LockFailure = Exclude<LockResult['kind'], 'ok'>;

function lockFailure(code: string): LockFailure | null {
  if (code === 'not_approver') return 'not_approver';
  if (code === 'stale_version') return 'stale';
  if (code === 'flow_locked') return 'locked';
  if (code === 'flow_not_found') return 'gone';
  return null;
}

export async function lock(account: Account, id: number, baseVersion: number, signer: { name: string; role: string; date: string }): Promise<LockResult> {
  const answer = await post(account, `${base}/${id}/lock`, { base_version: baseVersion, name: signer.name, role_label: signer.role, date: signer.date });
  if (answer.ok) return { kind: 'ok', doc: flowFrom(docOf(answer.body)) };
  const failure = lockFailure(answer.code);
  if (failure) return { kind: failure };
  throw new ApiError(answer.code, answer.status, typeof answer.body?.message === 'string' ? answer.body.message : null);
}

export async function unlock(account: Account, id: number, baseVersion: number): Promise<LockResult> {
  const answer = await post(account, `${base}/${id}/unlock`, { base_version: baseVersion });
  if (answer.ok) return { kind: 'ok', doc: flowFrom(docOf(answer.body)) };
  if (answer.code === 'not_approver') return { kind: 'not_approver' };
  if (answer.code === 'stale_version') return { kind: 'stale' };
  throw new ApiError(answer.code, answer.status, typeof answer.body?.message === 'string' ? answer.body.message : null);
}

export async function awaiting(account: Account): Promise<AwaitingFlow[]> {
  return awaitingFrom(await bearer<unknown>(account, `${base}/awaiting`));
}

export async function versions(account: Account, id: number): Promise<Version[]> {
  return versionsFrom(await bearer<unknown>(account, `${base}/${id}/versions`));
}

export async function version(account: Account, id: number, number: number): Promise<FlowDoc> {
  return document(account, id, number);
}

export type ImportDocument = { name: string; mimetype: string; data: string };

export async function importFrom(account: Account, programmeId: number, documents: ImportDocument[], idempotencyKey: string): Promise<Imported> {
  const answer = await post(account, `${base}/import`, { programme_id: programmeId, documents, idempotency_key: idempotencyKey }, importDeadlineMs);
  if (!answer.ok) throw new ApiError(answer.code, answer.status, typeof answer.body?.message === 'string' ? answer.body.message : null);
  const flows = Array.isArray(answer.body.flows)
    ? answer.body.flows.flatMap((item) => {
        const flow = bodyOf(item);
        if (!flow || typeof flow.id !== 'number') return [];
        return [{ id: flow.id, code: typeof flow.code === 'string' ? flow.code : '', title: typeof flow.title === 'string' ? flow.title : '' }];
      })
    : [];
  return { flows, warnings: Array.isArray(answer.body.warnings) ? answer.body.warnings.filter((item): item is string => typeof item === 'string') : [] };
}

export function conflictsOf(answer: SaveAnswer): Conflict[] {
  return answer.conflicts.length ? answer.conflicts : conflictsFrom([]);
}

function cardOf(body: Raw | null): FlowCard {
  const card = cardFrom(body?.card ?? body);
  if (!card) throw new ApiError('server', 200);
  return card;
}

export async function readCard(account: Account, id: number): Promise<FlowCard> {
  return cardOf(bodyOf(await bearer<unknown>(account, `${base}/card/${id}`)));
}

export async function readFlowCard(account: Account, id: number, version: number | null): Promise<FlowCard> {
  return cardOf(bodyOf(await bearer<unknown>(account, `${base}/${id}/card`, version ? { query: { version } } : {})));
}

export async function pressCard(account: Account, id: number, act: CardAct, latest: boolean): Promise<FlowCard> {
  const answer = await post(account, `${base}/card/${id}/${act}`, latest ? { latest: true } : {}, importDeadlineMs);
  if (!answer.ok) throw new ApiError(answer.code, answer.status, typeof answer.body?.message === 'string' ? answer.body.message : null);
  return cardOf(answer.body);
}

export function cardFilePath(id: number): string {
  return `${base}/card/${id}/file`;
}

export function exportPath(id: number): string {
  return `${base}/${id}/export.pdf`;
}

export function exportName(doc: FlowDoc): string {
  const code = (doc.flow.code || String(doc.flow.id)).replace(/[^\p{L}\p{N}._-]+/gu, '-');
  return `${code}-v${doc.flow.version}.pdf`;
}
