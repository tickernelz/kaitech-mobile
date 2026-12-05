import { ApiError, bearer } from '../../api/odoo';
import type { Account } from '../../auth/oauth';
import { photoFrom, type Photo } from '../people/photo';

export type Box = 'waiting' | 'mine' | 'done';
export type ApprovalState = 'waiting' | 'approved' | 'rejected' | 'cancelled';
export type StepState = 'done' | 'current' | 'next' | 'rejected' | 'skipped';

export type Source = { key: string; label: string };
export type Stage = { label: string; step: number; steps: number };
export type Requester = { userId: number | null; partnerId: number | null; name: string; photo: Photo | null; jobTitle: string; team: string };

export type ApprovalItem = {
  source: string;
  id: number;
  title: string;
  summary: string;
  state: ApprovalState;
  needsMe: boolean;
  stage: Stage | null;
  requester: Requester;
  submittedAt: string | null;
  decidedAt: string | null;
};

export type ApprovalPage = { sources: Source[]; waiting: number; items: ApprovalItem[]; next: number | null };

export type Field = { label: string; value: string };
export type Line = { label: string; detail: string; value: string };
export type Decision = { verdict: 'approved' | 'rejected'; by: string; userId: number | null; reason: string | null; decidedAt: string | null };
export type Step = { name: string; role: string; state: StepState; isMe: boolean; decidedAt: string | null };

export type ApprovalDetail = ApprovalItem & {
  fields: Field[];
  lines: Line[];
  reason: string | null;
  decision: Decision | null;
  flow: Step[];
  actions: { approve: boolean; reject: boolean };
};

export const boxes: Box[] = ['waiting', 'mine', 'done'];
export const pageSize = 30;
export const reasonLimit = 500;

const states = new Set<string>(['waiting', 'approved', 'rejected', 'cancelled']);
const stepStates = new Set<string>(['done', 'current', 'next', 'rejected', 'skipped']);

type Raw = Record<string, unknown>;

function isRecord(value: unknown): value is Raw {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function str(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function text(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value : null;
}

function whole(value: unknown): number | null {
  return typeof value === 'number' && Number.isInteger(value) ? value : null;
}

function list(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function sourceFrom(value: unknown): Source | null {
  if (!isRecord(value) || !text(value.key)) return null;
  return { key: str(value.key), label: text(value.label) ?? str(value.key) };
}

function stageFrom(value: unknown): Stage | null {
  if (!isRecord(value) || !text(value.label)) return null;
  return { label: str(value.label), step: whole(value.step) ?? 1, steps: whole(value.steps) ?? 1 };
}

function requesterFrom(value: unknown): Requester {
  const raw = isRecord(value) ? value : {};
  return {
    userId: whole(raw.user_id),
    partnerId: whole(raw.partner_id),
    name: str(raw.name),
    photo: photoFrom(raw.photo) ?? null,
    jobTitle: str(raw.job_title),
    team: str(raw.team),
  };
}

export function itemFrom(value: unknown): ApprovalItem | null {
  if (!isRecord(value)) return null;
  const id = whole(value.id);
  if (id === null || !text(value.source)) return null;
  return {
    source: str(value.source),
    id,
    title: str(value.title),
    summary: str(value.summary),
    state: states.has(str(value.state)) ? (value.state as ApprovalState) : 'waiting',
    needsMe: value.needs_me === true,
    stage: stageFrom(value.stage),
    requester: requesterFrom(value.requester),
    submittedAt: text(value.submitted_at),
    decidedAt: text(value.decided_at),
  };
}

export function pageFrom(value: unknown): ApprovalPage {
  const raw = isRecord(value) ? value : {};
  const counts = isRecord(raw.counts) ? raw.counts : {};
  return {
    sources: list(raw.sources).map(sourceFrom).filter((one): one is Source => one !== null),
    waiting: whole(counts.waiting) ?? 0,
    items: list(raw.items).map(itemFrom).filter((one): one is ApprovalItem => one !== null),
    next: whole(raw.next_offset),
  };
}

function decisionFrom(value: unknown): Decision | null {
  if (!isRecord(value) || (value.verdict !== 'approved' && value.verdict !== 'rejected')) return null;
  return { verdict: value.verdict, by: str(value.by), userId: whole(value.user_id), reason: text(value.reason), decidedAt: text(value.decided_at) };
}

function stepFrom(value: unknown): Step | null {
  if (!isRecord(value) || !text(value.name)) return null;
  return {
    name: str(value.name),
    role: str(value.role),
    state: stepStates.has(str(value.state)) ? (value.state as StepState) : 'next',
    isMe: value.is_me === true,
    decidedAt: text(value.decided_at),
  };
}

export function detailFrom(value: unknown): ApprovalDetail | null {
  const raw = isRecord(value) && isRecord(value.approval) ? value.approval : null;
  const item = itemFrom(raw);
  if (!raw || !item) return null;
  const actions = isRecord(raw.actions) ? raw.actions : {};
  return {
    ...item,
    fields: list(raw.fields)
      .filter(isRecord)
      .filter((field) => text(field.label))
      .map((field) => ({ label: str(field.label), value: str(field.value) })),
    lines: list(raw.lines)
      .filter(isRecord)
      .filter((line) => text(line.label))
      .map((line) => ({ label: str(line.label), detail: str(line.detail), value: str(line.value) })),
    reason: text(raw.reason),
    decision: decisionFrom(raw.decision),
    flow: list(raw.flow).map(stepFrom).filter((one): one is Step => one !== null),
    actions: { approve: actions.approve === true, reject: actions.reject === true },
  };
}

export function listPath(box: Box, source: string | null): string {
  return `approvals.${box}.${source ?? 'all'}`;
}

export function detailPath(source: string, id: number): string {
  return `approvals.detail.${source}.${id}`;
}

export async function readPage(account: Account, box: Box, source: string | null, offset = 0): Promise<ApprovalPage> {
  const query: Record<string, string | number> = { box, limit: pageSize, offset };
  if (source) query.source = source;
  return pageFrom(await bearer<unknown>(account, '/kaitech_mobile/approvals', { query }));
}

function path(source: string, id: number): string {
  return `/kaitech_mobile/approvals/${encodeURIComponent(source)}/${id}`;
}

function shaped(value: unknown): ApprovalDetail {
  const detail = detailFrom(value);
  if (!detail) throw new ApiError('unknown', 200);
  return detail;
}

export async function readDetail(account: Account, source: string, id: number): Promise<ApprovalDetail> {
  return shaped(await bearer<unknown>(account, path(source, id)));
}

export type Verdict = 'approve' | 'reject';

export type Decided = { approval: ApprovalDetail; already: boolean };

export function settledByMe(approval: ApprovalDetail, verdict: Verdict, userId: number): boolean {
  const wanted = verdict === 'approve' ? 'approved' : 'rejected';
  return approval.decision?.verdict === wanted && approval.decision.userId === userId;
}

export async function decide(account: Account, source: string, id: number, verdict: Verdict, reason?: string): Promise<Decided> {
  try {
    const answer = await bearer<unknown>(account, `${path(source, id)}/${verdict}`, { method: 'POST', body: verdict === 'reject' ? { reason } : {} });
    return { approval: shaped(answer), already: false };
  } catch (error) {
    const approval = error instanceof ApiError && error.code === 'already_decided' ? detailFrom(error.body) : null;
    if (!approval) throw error;
    return { approval, already: !settledByMe(approval, verdict, account.userId) };
  }
}
