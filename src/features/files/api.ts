import { ApiError, bearer, bearerFile, rpc } from '../../api/odoo';
import type { Account } from '../../auth/oauth';
import { isRecord, list, namedFrom, present, str, text, whole, type Named } from '../../api/shape';

export type Space = 'mine' | 'project' | 'shared';
export type PlaceKind = 'mine' | 'project' | 'task' | 'chat';

export type FileItem = {
  id: number;
  name: string;
  mimetype: string;
  size: number;
  createdAt: string | null;
  createdBy: Named | null;
  space: Space;
  place: { kind: PlaceKind; id: number | null; name: string | null };
  project: Named | null;
  canChangeAccess: boolean;
  hasThumbnail: boolean;
};

export type FilePage = { files: FileItem[]; next: string | null };
export type Folder = { id: number; name: string; fileCount: number };

export const spaces: Space[] = ['mine', 'shared', 'project'];
export const filePageSize = 30;

const spaceSet = new Set<string>(['mine', 'project', 'shared']);
const placeSet = new Set<string>(['mine', 'project', 'task', 'chat']);

export function fileFrom(value: unknown): FileItem | null {
  if (!isRecord(value)) return null;
  const id = whole(value.id);
  if (id === null) return null;
  const place = isRecord(value.place) ? value.place : {};
  return {
    id,
    name: str(value.name) || `file-${id}`,
    mimetype: str(value.mimetype),
    size: whole(value.size) ?? 0,
    createdAt: text(value.created_at),
    createdBy: namedFrom(value.created_by),
    space: spaceSet.has(str(value.space)) ? (value.space as Space) : 'mine',
    place: { kind: placeSet.has(str(place.kind)) ? (place.kind as PlaceKind) : 'mine', id: whole(place.id), name: text(place.name) },
    project: namedFrom(value.project),
    canChangeAccess: value.can_change_access === true,
    hasThumbnail: value.has_thumbnail === true,
  };
}

export function pageFrom(value: unknown): FilePage {
  const raw = isRecord(value) ? value : {};
  return { files: list(raw.files).map(fileFrom).filter(present), next: text(raw.next_cursor) };
}

export function foldersFrom(value: unknown): Folder[] {
  const raw = isRecord(value) ? value : {};
  return list(raw.projects)
    .map((one) => {
      if (!isRecord(one)) return null;
      const id = whole(one.id);
      return id === null ? null : { id, name: str(one.name), fileCount: whole(one.file_count) ?? 0 };
    })
    .filter(present);
}

function single(value: unknown): FileItem {
  const file = isRecord(value) ? fileFrom(value.file) : null;
  if (!file) throw new ApiError('unknown', 200);
  return file;
}

export function filesPath(space: Space, project: number | null, q: string): string {
  return `files.${space}.${project ?? 'all'}.${q}`;
}

export async function readFiles(account: Account, space: Space, options: { project?: number | null; q?: string; cursor?: string | null; limit?: number } = {}): Promise<FilePage> {
  const query: Record<string, string | number> = { space, limit: options.limit ?? filePageSize };
  if (options.project) query.project_id = options.project;
  if (options.q) query.q = options.q;
  if (options.cursor) query.cursor = options.cursor;
  return pageFrom(await bearer<unknown>(account, '/kaitech_mobile/files', { query }));
}

export async function searchFiles(account: Account, q: string, limit = 10): Promise<FileItem[]> {
  const pages = await Promise.all(spaces.map((space) => readFiles(account, space, { q, limit }).catch(() => ({ files: [], next: null }))));
  const seen = new Set<number>();
  return pages.flatMap((page) => page.files).filter((file) => !seen.has(file.id) && !!seen.add(file.id));
}

export async function readFolders(account: Account, q = ''): Promise<Folder[]> {
  return foldersFrom(await bearer<unknown>(account, '/kaitech_mobile/files/projects', { query: q ? { q, limit: 200 } : { limit: 200 } }));
}

export type Place = { place: 'mine' } | { place: 'project'; projectId: number } | { place: 'task'; taskId: number };

export function samePlace(a: Place | null, b: Place | null): boolean {
  if (!a || !b) return a === b;
  if (a.place === 'mine' || b.place === 'mine') return a.place === b.place;
  if (a.place === 'project') return b.place === 'project' && a.projectId === b.projectId;
  return b.place === 'task' && a.taskId === b.taskId;
}

export function placeOf(file: FileItem): Place | null {
  if (file.place.kind === 'mine') return { place: 'mine' };
  if (file.place.kind === 'project' && file.place.id) return { place: 'project', projectId: file.place.id };
  if (file.place.kind === 'task' && file.place.id) return { place: 'task', taskId: file.place.id };
  return null;
}

export async function uploadFile(account: Account, picked: { uri: string; mimeType: string }, key: string, place: Place): Promise<FileItem> {
  const parameters: Record<string, string> = { key };
  if (place.place === 'project') parameters.project_id = String(place.projectId);
  if (place.place === 'task') parameters.task_id = String(place.taskId);
  return single(await bearerFile<unknown>(account, '/kaitech_mobile/files', picked.uri, picked.mimeType, parameters));
}

export async function moveFile(account: Account, id: number, place: Place): Promise<FileItem> {
  const body = place.place === 'mine' ? { place: 'mine' } : place.place === 'project' ? { place: 'project', project_id: place.projectId } : { place: 'task', task_id: place.taskId };
  return single(await bearer<unknown>(account, `/kaitech_mobile/files/${id}/access`, { method: 'POST', body }));
}

export type TaskPlace = { id: number; name: string };

export async function readTasks(account: Account, project: number, q = '', limit = 30): Promise<TaskPlace[]> {
  const said = q.trim();
  const page = await rpc<{ records: { id: number; display_name: string }[] }>(account, 'project.task', 'web_search_read', [], {
    domain: [['project_id', '=', project], ['is_closed', '=', false], ...(said ? [['name', 'ilike', said]] : [])],
    specification: { display_name: {} },
    order: 'priority desc, date_deadline asc, id desc',
    limit,
  });
  return page.records.map((row) => ({ id: row.id, name: row.display_name }));
}

export async function shareFile(account: Account, id: number, channelId: number, key: string): Promise<{ channelId: number }> {
  const answer = await bearer<unknown>(account, `/kaitech_mobile/files/${id}/share`, { method: 'POST', body: { channel_id: channelId, key } });
  return { channelId: (isRecord(answer) ? whole(answer.channel_id) : null) ?? channelId };
}

export function contentUrl(account: Account, id: number, thumbnail = false): string {
  return `${account.origin}/kaitech_mobile/files/${id}/content${thumbnail ? '?thumbnail=1' : '?download=1'}`;
}

export type FileKind = 'pdf' | 'sheet' | 'image' | 'text' | 'other';

export function kindOf(file: Pick<FileItem, 'name' | 'mimetype'>): FileKind {
  const mime = file.mimetype.toLowerCase();
  const ext = /\.([a-z0-9]+)$/i.exec(file.name)?.[1]?.toLowerCase() ?? '';
  if (mime === 'application/pdf' || ext === 'pdf') return 'pdf';
  if (mime.startsWith('image/')) return 'image';
  if (mime.includes('spreadsheet') || mime.includes('excel') || mime === 'text/csv' || ['xls', 'xlsx', 'csv', 'ods'].includes(ext)) return 'sheet';
  if (mime.startsWith('text/') || mime.includes('word') || mime.includes('document') || ['doc', 'docx', 'odt', 'txt', 'md', 'rtf'].includes(ext)) return 'text';
  return 'other';
}
