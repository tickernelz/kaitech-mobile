import type { Account } from '../../auth/oauth';
import { rpc } from '../../api/odoo';
import { isoDay, noteHtml, plainNote } from '../activity/odoo';
import { parseServerDate } from '../discovery/dates';

export type TaskWhose = 'mine' | 'followed' | 'assigned';

export type TaskDue = 'overdue' | 'today' | 'planned' | 'none';

export type ProjectTask = {
  id: number;
  name: string;
  projectId: number | null;
  projectName: string;
  stageId: number | null;
  stageName: string;
  userIds: number[];
  userNames: string[];
  deadline: string;
  reminder: string;
  priority: number;
  state: string;
};

export type TaskDetail = ProjectTask & { description: string; personalStageId: number | null; personalStageName: string; createdBy: string };

export type TaskPage = { rows: ProjectTask[]; total: number };

export type Stage = { id: number; name: string; fold: boolean };

export type NewTask = { name: string; projectId: number | null; userId: number; deadline: string; priority: number; note: string };

export type Project = { id: number; name: string };

export const taskPage = 30;

export const closedStates = ['1_done', '1_canceled'];

export const openTask: unknown[] = [['state', 'not in', closedStates], '|', ['stage_id', '=', false], ['stage_id.fold', '=', false]];

export function whoseDomain(whose: TaskWhose, uid: number): unknown[] {
  if (whose === 'mine') return [['user_ids', 'in', [uid]], ...openTask];
  if (whose === 'followed') return [['message_is_follower', '=', true], ['user_ids', 'not in', [uid]], ...openTask];
  return [['create_uid', '=', uid], ['user_ids', 'not in', [uid]], ...openTask];
}

const named = { fields: { display_name: {} } };

const rowSpec = {
  name: {},
  project_id: named,
  stage_id: named,
  user_ids: named,
  date_deadline: {},
  my_activity_date_deadline: {},
  priority: {},
  state: {},
};

const detailSpec = { ...rowSpec, description: {}, personal_stage_type_id: named, create_uid: named };

type Raw = Record<string, unknown>;

function text(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function relation(value: unknown): { id: number; name: string } | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const row = value as Raw;
  return typeof row.id === 'number' ? { id: row.id, name: text(row.display_name) } : null;
}

function relations(value: unknown): { id: number; name: string }[] {
  return Array.isArray(value) ? value.map(relation).filter((row): row is { id: number; name: string } => row !== null) : [];
}

export function taskFrom(row: Raw): ProjectTask | null {
  if (typeof row.id !== 'number') return null;
  const project = relation(row.project_id);
  const stage = relation(row.stage_id);
  const users = relations(row.user_ids);
  const priority = Number(row.priority);
  return {
    id: row.id,
    name: text(row.name),
    projectId: project?.id ?? null,
    projectName: project?.name ?? '',
    stageId: stage?.id ?? null,
    stageName: stage?.name ?? '',
    userIds: users.map((user) => user.id),
    userNames: users.map((user) => user.name),
    deadline: text(row.date_deadline),
    reminder: text(row.my_activity_date_deadline),
    priority: Number.isInteger(priority) && priority > 0 ? Math.min(priority, 3) : 0,
    state: text(row.state),
  };
}

function detailFrom(row: Raw): TaskDetail | null {
  const task = taskFrom(row);
  if (!task) return null;
  const personal = relation(row.personal_stage_type_id);
  return {
    ...task,
    description: plainNote(text(row.description)),
    personalStageId: personal?.id ?? null,
    personalStageName: personal?.name ?? '',
    createdBy: relation(row.create_uid)?.name ?? '',
  };
}

const dateOnly = /^(\d{4})-(\d{2})-(\d{2})(?: 00:00:00)?$/;

function endOfDay(value: string): Date | null {
  const match = dateOnly.exec(value);
  return match ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 23, 59, 59) : null;
}

export function dueAt(task: Pick<ProjectTask, 'deadline' | 'reminder'>): Date | null {
  if (task.deadline) return endOfDay(task.deadline) ?? parseServerDate(task.deadline);
  return endOfDay(task.reminder);
}

export function dueDay(task: Pick<ProjectTask, 'deadline' | 'reminder'>): string {
  const at = dueAt(task);
  return at ? isoDay(at) : '';
}

export function dueTime(task: Pick<ProjectTask, 'deadline'>): Date | null {
  return !task.deadline || dateOnly.test(task.deadline) ? null : parseServerDate(task.deadline);
}

export function dueOfTask(task: Pick<ProjectTask, 'deadline' | 'reminder'>, now: Date): TaskDue {
  const at = dueAt(task);
  if (!at) return 'none';
  if (at.getTime() < now.getTime()) return 'overdue';
  return isoDay(at) === isoDay(now) ? 'today' : 'planned';
}

export type TaskSection = { key: TaskDue; data: ProjectTask[] };

const dueOrder: TaskDue[] = ['overdue', 'today', 'planned', 'none'];

export function byTaskDue(tasks: ProjectTask[], now: Date): TaskSection[] {
  const buckets = new Map<TaskDue, ProjectTask[]>(dueOrder.map((key) => [key, []]));
  for (const task of tasks) buckets.get(dueOfTask(task, now))?.push(task);
  for (const list of buckets.values()) list.sort((a, b) => (dueAt(a)?.getTime() ?? 0) - (dueAt(b)?.getTime() ?? 0) || b.priority - a.priority || b.id - a.id);
  return dueOrder.map((key) => ({ key, data: buckets.get(key) ?? [] })).filter((section) => section.data.length > 0);
}

export function serverMoment(at: Date): string {
  return at.toISOString().slice(0, 19).replace('T', ' ');
}

export async function tasks(account: Account, whose: TaskWhose, offset = 0): Promise<TaskPage> {
  const answer = await rpc<{ length: number; records: Raw[] }>(account, 'project.task', 'web_search_read', [], {
    domain: whoseDomain(whose, account.userId),
    specification: rowSpec,
    offset,
    limit: taskPage,
    order: 'date_deadline asc, priority desc, id desc',
  });
  return { rows: answer.records.map(taskFrom).filter((row): row is ProjectTask => row !== null), total: answer.length };
}

export function lateDomain(now: Date): unknown[] {
  const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  const dueToday = [`${isoDay(now)} 00:00:00`, `${isoDay(tomorrow)} 00:00:00`];
  return [
    '|',
    '&',
    ['date_deadline', '<', serverMoment(now)],
    ['date_deadline', 'not in', dueToday],
    '&',
    ['date_deadline', '=', false],
    ['my_activity_date_deadline', '<', isoDay(now)],
  ];
}

export function lateTasks(account: Account, now = new Date()): Promise<number> {
  return rpc<number>(account, 'project.task', 'search_count', [[...whoseDomain('mine', account.userId), ...lateDomain(now)]]);
}

export async function assignedTasks(account: Account, ids: number[]): Promise<number[]> {
  if (!ids.length) return [];
  const listed = ['&', ['active', '=', true], '&', ...openTask];
  return rpc<number[]>(account, 'project.task', 'search', [[['id', 'in', ids], ['user_ids', 'in', [account.userId]], '|', ['project_id', '=', false], ...listed]], {
    context: { active_test: false },
  });
}

export async function task(account: Account, id: number): Promise<TaskDetail> {
  const answer = await rpc<Raw[]>(account, 'project.task', 'web_read', [[id]], { specification: detailSpec });
  const found = answer.length ? detailFrom(answer[0]) : null;
  if (!found) throw Object.assign(new Error('not_found'), { code: 'not_found' });
  return found;
}

export async function stages(account: Account, detail: Pick<TaskDetail, 'projectId'>): Promise<Stage[]> {
  const domain = detail.projectId ? [['project_ids', 'in', [detail.projectId]]] : [['user_id', '=', account.userId]];
  const rows = await rpc<Raw[]>(account, 'project.task.type', 'search_read', [domain], { fields: ['name', 'fold'], order: 'sequence, id' });
  return rows.filter((row) => typeof row.id === 'number').map((row) => ({ id: row.id as number, name: text(row.name), fold: row.fold === true }));
}

export function moveTo(account: Account, detail: Pick<TaskDetail, 'id' | 'projectId'>, stageId: number) {
  const field = detail.projectId ? 'stage_id' : 'personal_stage_type_id';
  return rpc<boolean>(account, 'project.task', 'write', [[detail.id], { [field]: stageId }]);
}

export function finish(account: Account, id: number) {
  return rpc<boolean>(account, 'project.task', 'write', [[id], { state: '1_done' }]);
}

export function reopen(account: Account, id: number) {
  return rpc<boolean>(account, 'project.task', 'write', [[id], { state: '01_in_progress' }]);
}

export async function projects(account: Account, query: string): Promise<Project[]> {
  const rows = await rpc<unknown[]>(account, 'project.project', 'name_search', [], { name: query, limit: 20 });
  return rows
    .filter((row): row is [number, string] => Array.isArray(row) && typeof row[0] === 'number')
    .map(([id, name]) => ({ id, name: text(name) }));
}

export async function createTask(account: Account, input: NewTask): Promise<number | null> {
  const name = input.name.trim();
  const note = noteHtml(input.note) || false;
  if (!input.projectId && input.userId === account.userId) {
    const wizard = await rpc<number>(account, 'mail.activity.todo.create', 'create', [{ summary: name, note, date_deadline: input.deadline }]);
    await rpc<unknown>(account, 'mail.activity.todo.create', 'create_todo_activity', [[wizard]]);
    return null;
  }
  return rpc<number>(account, 'project.task', 'create', [
    {
      name,
      project_id: input.projectId || false,
      user_ids: [[6, 0, [input.userId]]],
      date_deadline: input.deadline || false,
      priority: String(input.priority),
      description: note,
    },
  ]);
}
