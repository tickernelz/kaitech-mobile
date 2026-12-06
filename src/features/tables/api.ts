import { ApiError, bearer } from '../../api/odoo';
import type { Account } from '../../auth/oauth';
import { isRecord, list, present, str, text, whole } from '../../api/shape';

export type View = 'list' | 'kanban' | 'calendar' | 'gallery';
export type ColumnType = 'char' | 'text' | 'html' | 'integer' | 'float' | 'monetary' | 'boolean' | 'date' | 'datetime' | 'selection' | 'many2one' | 'many2many';

export type Column = {
  name: string;
  label: string;
  type: ColumnType;
  required: boolean;
  readonly: boolean;
  selection: [string, string][] | null;
  relationLabel: string | null;
  widget: string | null;
};

export type TableSummary = { id: number; name: string; model: string; views: View[]; canCreate: boolean };

export type TableInfo = TableSummary & {
  rowCount: number;
  columns: Column[];
  kanban: { groupBy: string; label: string } | null;
  calendar: { dateStart: string; dateStop: string | null; allDay: string | null } | null;
  gallery: { imageField: string } | null;
  form: Column[];
};

export type Value = string | number | boolean | null | { id: number; name: string } | { id: number; name: string }[];
export type Row = { id: number; displayName: string; values: Record<string, Value>; group: string | null; hasImage: boolean };
export type RowPage = { rows: Row[]; next: string | null; total: number };
export type Group = { key: string; label: string | null; count: number };
export type Option = { id: number; name: string };

export const views: View[] = ['list', 'kanban', 'calendar', 'gallery'];
export const rowPageSize = 30;

const viewSet = new Set<string>(views);
const typeSet = new Set<string>(['char', 'text', 'html', 'integer', 'float', 'monetary', 'boolean', 'date', 'datetime', 'selection', 'many2one', 'many2many']);

function viewsOf(value: unknown): View[] {
  const found = list(value).filter((one): one is View => typeof one === 'string' && viewSet.has(one));
  return found.includes('list') ? found : ['list', ...found];
}

export function summaryFrom(value: unknown): TableSummary | null {
  if (!isRecord(value)) return null;
  const id = whole(value.id);
  if (id === null) return null;
  return { id, name: str(value.name), model: str(value.model), views: viewsOf(value.views), canCreate: value.can_create === true };
}

function columnFrom(value: unknown): Column | null {
  if (!isRecord(value) || !text(value.name) || !typeSet.has(str(value.type))) return null;
  const selection = Array.isArray(value.selection)
    ? value.selection.filter((pair): pair is [string, string] => Array.isArray(pair) && typeof pair[0] === 'string').map(([key, label]) => [key, typeof label === 'string' ? label : key] as [string, string])
    : null;
  return {
    name: str(value.name),
    label: text(value.label) ?? str(value.name),
    type: value.type as ColumnType,
    required: value.required === true,
    readonly: value.readonly === true,
    selection,
    relationLabel: text(value.relation_label),
    widget: text(value.widget),
  };
}

export function tablesFrom(value: unknown): TableSummary[] {
  const raw = isRecord(value) ? value : {};
  return list(raw.tables).map(summaryFrom).filter(present);
}

export function infoFrom(value: unknown): TableInfo {
  const raw = isRecord(value) && isRecord(value.table) ? value.table : null;
  const summary = summaryFrom(raw);
  if (!raw || !summary) throw new ApiError('unknown', 200);
  const kanban = isRecord(raw.kanban) && text(raw.kanban.group_by) ? { groupBy: str(raw.kanban.group_by), label: text(raw.kanban.label) ?? str(raw.kanban.group_by) } : null;
  const calendar = isRecord(raw.calendar) && text(raw.calendar.date_start) ? { dateStart: str(raw.calendar.date_start), dateStop: text(raw.calendar.date_stop), allDay: text(raw.calendar.all_day) } : null;
  const gallery = isRecord(raw.gallery) && text(raw.gallery.image_field) ? { imageField: str(raw.gallery.image_field) } : null;
  return {
    ...summary,
    rowCount: whole(raw.row_count) ?? 0,
    columns: list(raw.columns).map(columnFrom).filter(present),
    kanban,
    calendar,
    gallery,
    form: list(raw.form).map(columnFrom).filter(present),
  };
}

function valueFrom(value: unknown): Value {
  if (value === null || typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') return value;
  if (Array.isArray(value)) return value.filter(isRecord).map((one) => ({ id: whole(one.id) ?? 0, name: str(one.name) }));
  if (isRecord(value)) return { id: whole(value.id) ?? 0, name: str(value.name) };
  return null;
}

export function rowFrom(value: unknown): Row | null {
  if (!isRecord(value)) return null;
  const id = whole(value.id);
  if (id === null) return null;
  const values = isRecord(value.values) ? Object.fromEntries(Object.entries(value.values).map(([key, one]) => [key, valueFrom(one)])) : {};
  return { id, displayName: str(value.display_name), values, group: text(value.group), hasImage: value.has_image === true };
}

export function rowsFrom(value: unknown): RowPage {
  const raw = isRecord(value) ? value : {};
  return { rows: list(raw.rows).map(rowFrom).filter(present), next: text(raw.next_cursor), total: whole(raw.total) ?? 0 };
}

export function groupsFrom(value: unknown): Group[] {
  const raw = isRecord(value) ? value : {};
  return list(raw.groups)
    .map((one) => (isRecord(one) && text(one.key) ? { key: str(one.key), label: text(one.label), count: whole(one.count) ?? 0 } : null))
    .filter(present);
}

export type RowQuery = { q?: string; group?: string; start?: string; end?: string; cursor?: string | null; limit?: number };

export function rowsPath(table: number, query: RowQuery): string {
  return `tables.rows.${table}.${query.group ?? ''}.${query.start ?? ''}.${query.end ?? ''}.${query.q ?? ''}`;
}

export function infoPath(id: number): string {
  return `tables.info.${id}`;
}

export async function readTables(account: Account): Promise<TableSummary[]> {
  return tablesFrom(await bearer<unknown>(account, '/kaitech_mobile/tables'));
}

export async function readTable(account: Account, id: number): Promise<TableInfo> {
  return infoFrom(await bearer<unknown>(account, `/kaitech_mobile/tables/${id}`));
}

export async function readRows(account: Account, table: number, query: RowQuery = {}): Promise<RowPage> {
  const sent: Record<string, string | number> = { limit: query.limit ?? rowPageSize };
  if (query.q) sent.q = query.q;
  if (query.group) sent.group = query.group;
  if (query.start) sent.start = query.start;
  if (query.end) sent.end = query.end;
  if (query.cursor) sent.cursor = query.cursor;
  return rowsFrom(await bearer<unknown>(account, `/kaitech_mobile/tables/${table}/rows`, { query: sent }));
}

export async function readGroups(account: Account, table: number): Promise<Group[]> {
  return groupsFrom(await bearer<unknown>(account, `/kaitech_mobile/tables/${table}/groups`));
}

export async function readOptions(account: Account, table: number, field: string, q: string): Promise<Option[]> {
  const answer = await bearer<unknown>(account, `/kaitech_mobile/tables/${table}/options`, { query: { field, q, limit: 20 } });
  const raw = isRecord(answer) ? answer : {};
  return list(raw.options)
    .map((one) => (isRecord(one) && whole(one.id) !== null ? { id: whole(one.id) as number, name: str(one.name) } : null))
    .filter(present);
}

export type Input = string | number | boolean | number[] | null;

export async function createRow(account: Account, table: number, values: Record<string, Input>, key: string): Promise<Row> {
  const answer = await bearer<unknown>(account, `/kaitech_mobile/tables/${table}/rows`, { method: 'POST', body: { values, key } });
  const row = isRecord(answer) ? rowFrom(answer.row) : null;
  if (!row) throw new ApiError('unknown', 200);
  return row;
}

export function imageUrl(account: Account, table: number, row: number): string {
  return `${account.origin}/kaitech_mobile/tables/${table}/rows/${row}/image`;
}

export function imageKey(accountId: string, table: number, row: number): string {
  return `${accountId}:table:${table}:row:${row}`;
}

export function rowUrl(origin: string, table: number, row: number): string {
  return `${origin}/odoo/action-${table}/${row}`;
}

export function rowOf(href: string, origin: string): { table: number; row: number } | null {
  if (!origin || !href.startsWith(`${origin}/odoo/action-`)) return null;
  const found = /^(\d+)\/(\d+)(?:[?#].*)?$/.exec(href.slice(origin.length + '/odoo/action-'.length));
  return found ? { table: Number(found[1]), row: Number(found[2]) } : null;
}
