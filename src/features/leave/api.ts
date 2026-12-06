import { bearer, bearerForm, type FormFile } from '../../api/odoo';
import type { Account } from '../../auth/oauth';

export type Approval = 'none' | 'manager' | 'hr' | 'both';
export type ClashCode = 'on_leave' | 'covering' | 'not_working';
export type LeaveState = 'pending' | 'second_approval' | 'approved' | 'refused' | 'cancelled';

export type LeaveType = { id: number; name: string; remaining: number | null; allocated: number | null; taken: number | null; acceptsDocument: boolean; approval: Approval };
export type Clash = { code: ClashCode; dateFrom: string | null; dateTo: string | null };
export type Substitute = { id: number; name: string; jobTitle: string; department: string | null; available: boolean; clashes: Clash[] };
export type Step = { step: 'manager' | 'hr'; names: string[] };
export type Problem = { code: string; remaining: number | null; dateFrom: string | null; dateTo: string | null };
export type Preview = { days: number; remainingAfter: number | null; approvers: Step[]; problems: Problem[] };
export type LeaveFile = { id: number; name: string; mimetype: string; size: number };
export type Leave = {
  id: number;
  type: { id: number; name: string };
  dateFrom: string;
  dateTo: string;
  days: number;
  reason: string;
  state: LeaveState;
  substitute: { id: number; name: string } | null;
  approvers: Step[];
  files: LeaveFile[];
  createdAt: string;
  canCancel: boolean;
  refuseReason: string | null;
};
export type LeavePage = { leaves: Leave[]; next: number | null };
export type Ask = { key: string; typeId: number; dateFrom: string; dateTo: string; substituteId: number; reason: string; files: FormFile[] };

export const reasonLimit = 500;
export const mostFiles = 5;
export const largestFileBytes = 10 * 1024 * 1024;
export const typesPath = 'leave.types';
export const requestsPath = 'leave.requests';

export const dateProblems = new Set(['quota_exceeded', 'overlaps_own_leave', 'no_working_day', 'substitute_on_leave', 'substitute_covering', 'substitute_not_working']);

const approvals = new Set<string>(['none', 'manager', 'hr', 'both']);
const clashCodes = new Set<string>(['on_leave', 'covering', 'not_working']);
const states = new Set<string>(['pending', 'second_approval', 'approved', 'refused', 'cancelled']);
const day = /^\d{4}-\d{2}-\d{2}$/;

type Raw = Record<string, unknown>;

function isRecord(value: unknown): value is Raw {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function str(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function whole(value: unknown): number | null {
  return typeof value === 'number' && Number.isInteger(value) ? value : null;
}

function num(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function date(value: unknown): string | null {
  return typeof value === 'string' && day.test(value) ? value : null;
}

function list(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function typeFrom(value: unknown): LeaveType | null {
  if (!isRecord(value)) return null;
  const id = whole(value.id);
  if (id === null) return null;
  return {
    id,
    name: str(value.name),
    remaining: num(value.remaining_days),
    allocated: num(value.allocated_days),
    taken: num(value.taken_days),
    acceptsDocument: value.accepts_document === true,
    approval: typeof value.approval === 'string' && approvals.has(value.approval) ? (value.approval as Approval) : 'manager',
  };
}

function clashFrom(value: unknown): Clash | null {
  if (!isRecord(value) || typeof value.code !== 'string' || !clashCodes.has(value.code)) return null;
  return { code: value.code as ClashCode, dateFrom: date(value.date_from), dateTo: date(value.date_to) };
}

function substituteFrom(value: unknown): Substitute | null {
  if (!isRecord(value)) return null;
  const id = whole(value.employee_id);
  if (id === null) return null;
  return {
    id,
    name: str(value.name),
    jobTitle: str(value.job_title),
    department: typeof value.department === 'string' && value.department ? value.department : null,
    available: value.available === true,
    clashes: list(value.clashes).map(clashFrom).filter((one): one is Clash => one !== null),
  };
}

function stepFrom(value: unknown): Step | null {
  if (!isRecord(value) || (value.step !== 'manager' && value.step !== 'hr')) return null;
  return { step: value.step, names: list(value.names).filter((name): name is string => typeof name === 'string' && name.length > 0) };
}

function steps(value: unknown): Step[] {
  return list(value).map(stepFrom).filter((one): one is Step => one !== null);
}

function problemFrom(value: unknown): Problem | null {
  if (!isRecord(value) || typeof value.code !== 'string') return null;
  return { code: value.code, remaining: num(value.remaining_days), dateFrom: date(value.date_from), dateTo: date(value.date_to) };
}

export function previewFrom(value: unknown): Preview {
  const raw = isRecord(value) ? value : {};
  return {
    days: num(raw.days) ?? 0,
    remainingAfter: num(raw.remaining_days_after),
    approvers: steps(raw.approvers),
    problems: list(raw.problems).map(problemFrom).filter((one): one is Problem => one !== null),
  };
}

export function leaveFrom(value: unknown): Leave | null {
  if (!isRecord(value)) return null;
  const id = whole(value.id);
  const dateFrom = date(value.date_from);
  const dateTo = date(value.date_to);
  const type = isRecord(value.type) ? whole(value.type.id) : null;
  if (id === null || !dateFrom || !dateTo || type === null || typeof value.state !== 'string' || !states.has(value.state)) return null;
  const substitute = isRecord(value.substitute) ? whole(value.substitute.employee_id) : null;
  return {
    id,
    type: { id: type, name: isRecord(value.type) ? str(value.type.name) : '' },
    dateFrom,
    dateTo,
    days: num(value.days) ?? 0,
    reason: str(value.reason),
    state: value.state as LeaveState,
    substitute: substitute !== null && isRecord(value.substitute) ? { id: substitute, name: str(value.substitute.name) } : null,
    approvers: steps(value.approvers),
    files: list(value.files).flatMap((file) => {
      const fileId = isRecord(file) ? whole(file.id) : null;
      return fileId !== null && isRecord(file) ? [{ id: fileId, name: str(file.name), mimetype: str(file.mimetype), size: whole(file.size) ?? 0 }] : [];
    }),
    createdAt: str(value.created_at),
    canCancel: value.can_cancel === true,
    refuseReason: typeof value.refuse_reason === 'string' && value.refuse_reason ? value.refuse_reason : null,
  };
}

export function typesFrom(value: unknown): LeaveType[] {
  return list(isRecord(value) ? value.types : null).map(typeFrom).filter((one): one is LeaveType => one !== null);
}

export function substitutesFrom(value: unknown): Substitute[] {
  return list(isRecord(value) ? value.people : null).map(substituteFrom).filter((one): one is Substitute => one !== null);
}

export function pageFrom(value: unknown): LeavePage {
  const raw = isRecord(value) ? value : {};
  return { leaves: list(raw.leaves).map(leaveFrom).filter((one): one is Leave => one !== null), next: whole(raw.next_offset) };
}

function shaped(value: unknown): Leave {
  const found = leaveFrom(isRecord(value) ? value.leave : null);
  if (!found) throw new Error('leave_shape');
  return found;
}

export async function readTypes(account: Account): Promise<LeaveType[]> {
  return typesFrom(await bearer<unknown>(account, '/kaitech_mobile/leave/types'));
}

export async function readSubstitutes(account: Account, dateFrom: string, dateTo: string, query: string): Promise<Substitute[]> {
  const asked: Record<string, string | number> = { date_from: dateFrom, date_to: dateTo, limit: 50 };
  if (query.trim()) asked.q = query.trim().slice(0, 64);
  return substitutesFrom(await bearer<unknown>(account, '/kaitech_mobile/leave/substitutes', { query: asked }));
}

export async function preview(account: Account, typeId: number, dateFrom: string, dateTo: string, substituteId: number | null): Promise<Preview> {
  return previewFrom(
    await bearer<unknown>(account, '/kaitech_mobile/leave/preview', { method: 'POST', body: { type_id: typeId, date_from: dateFrom, date_to: dateTo, substitute_id: substituteId } }),
  );
}

export async function askLeave(account: Account, ask: Ask): Promise<Leave> {
  const fields = { key: ask.key, type_id: String(ask.typeId), date_from: ask.dateFrom, date_to: ask.dateTo, substitute_id: String(ask.substituteId), reason: ask.reason };
  if (!ask.files.length) return shaped(await bearer<unknown>(account, '/kaitech_mobile/leave', { method: 'POST', body: fields }));
  return shaped(await bearerForm<unknown>(account, '/kaitech_mobile/leave', fields, ask.files.map((file) => ({ field: 'files', file }))));
}

export async function readRequests(account: Account, offset = 0): Promise<LeavePage> {
  return pageFrom(await bearer<unknown>(account, '/kaitech_mobile/leave', { query: { limit: 30, offset } }));
}

export async function cancelLeave(account: Account, id: number): Promise<Leave> {
  return shaped(await bearer<unknown>(account, `/kaitech_mobile/leave/${id}/cancel`, { method: 'POST', body: {} }));
}
