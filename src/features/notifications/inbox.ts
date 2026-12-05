import { route, rpc } from '../../api/odoo';
import type { Account } from '../../auth/oauth';
import { plainText } from '../chat/html';
import { utc } from '../chat/odoo';

export type Notice = {
  id: number;
  title: string;
  body: string;
  author: string;
  at: number;
  model: string;
  resId: number;
  kind: string;
  unread: boolean;
};

export type NoticePage = { items: Notice[]; more: boolean };

export const noticePage = 30;

type Raw = Record<string, unknown>;

function isRecord(value: unknown): value is Raw {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function text(value: unknown): string {
  if (typeof value === 'string') return value;
  if (Array.isArray(value) && value[0] === 'markup' && typeof value[1] === 'string') return value[1];
  return '';
}

function idOf(value: unknown): number {
  if (typeof value === 'number' && Number.isInteger(value) && value > 0) return value;
  if (isRecord(value)) return idOf(value.id);
  return 0;
}

function records(data: unknown, model: string): Raw[] {
  if (!isRecord(data)) return [];
  const value = data[model];
  if (Array.isArray(value)) return value.filter(isRecord);
  return isRecord(value) ? [value] : [];
}

export function noticesFrom(answer: unknown, limit = noticePage): NoticePage {
  if (!isRecord(answer)) return { items: [], more: false };
  const ids = Array.isArray(answer.messages) ? answer.messages.filter((value): value is number => typeof value === 'number') : [];
  const data = answer.data;
  const partners = new Map(records(data, 'res.partner').map((partner) => [idOf(partner.id), text(partner.name)]));
  const threads = new Map(records(data, 'mail.thread').map((thread) => [`${text(thread.model)}:${idOf(thread.id)}`, text(thread.display_name) || text(thread.name)]));
  const messages = new Map(records(data, 'mail.message').map((message) => [idOf(message.id), message]));
  const items: Notice[] = [];
  for (const id of ids) {
    const raw = messages.get(id);
    if (!raw) continue;
    const model = text(raw.model);
    const resId = idOf(raw.res_id) || idOf(raw.thread);
    const title = text(raw.record_name) || threads.get(`${model}:${resId}`) || text(raw.subject);
    const body = plainText(text(raw.body)).trim() || (isRecord(raw.subtype_id) ? text(raw.subtype_id.description) : '');
    items.push({
      id,
      title,
      body,
      author: partners.get(idOf(raw.author_id)) ?? '',
      at: utc(raw.date),
      model,
      resId,
      kind: text(raw.message_type),
      unread: true,
    });
  }
  return { items, more: ids.length >= limit };
}

export async function inbox(account: Account, before?: number): Promise<NoticePage> {
  const answer = await route<unknown>(account, '/mail/inbox/messages', { fetch_params: { limit: noticePage, ...(before ? { before } : {}) } });
  return noticesFrom(answer);
}

export function markRead(account: Account, ids: number[]) {
  return rpc<unknown>(account, 'mail.message', 'set_message_done', [ids]);
}

export function markAllRead(account: Account) {
  return rpc<unknown>(account, 'mail.message', 'mark_all_as_read', []);
}

export function heldRecords(activities: { resModel: string; resId: number }[]): Set<string> {
  return new Set(activities.map((activity) => `${activity.resModel}:${activity.resId}`));
}

export function waitsOnMe(notice: Notice, held: Set<string>): boolean {
  return !!notice.model && notice.resId > 0 && held.has(`${notice.model}:${notice.resId}`);
}

export type Target = { kind: 'chat'; channelId: number; messageId: number } | { kind: 'programme'; id: number } | { kind: 'web'; model: string; id: number } | null;

export function targetOf(notice: Notice): Target {
  if (!notice.model || !notice.resId) return null;
  if (notice.model === 'discuss.channel') return { kind: 'chat', channelId: notice.resId, messageId: notice.id };
  if (notice.model === 'ck.engagement') return { kind: 'programme', id: notice.resId };
  return { kind: 'web', model: notice.model, id: notice.resId };
}
