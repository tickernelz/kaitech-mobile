import { rpc } from '../../api/odoo';
import type { Account } from '../../auth/oauth';

export type DocumentLine = { id: number; name: string; changedAt: string; changedBy: string; changedById: number; state: string };
export type DocumentBody = DocumentLine & { body: string; programme: number; programmeName: string };

type Named = { id: number; display_name: string } | false;
type Raw = { id: number; name: string; write_date: string; write_uid: Named; final_state: string; body?: string | false; engagement_id?: Named };

const MODEL = 'ck.source.text';
export const documentPage = 40;

function lineOf(row: Raw): DocumentLine {
  return { id: row.id, name: row.name, changedAt: row.write_date, changedBy: row.write_uid ? row.write_uid.display_name : '', changedById: row.write_uid ? row.write_uid.id : 0, state: row.final_state };
}

export async function documents(account: Account, programme: number, search: string, limit = documentPage): Promise<{ lines: DocumentLine[]; total: number }> {
  const said = search.trim();
  const page = await rpc<{ length: number; records: Raw[] }>(account, MODEL, 'web_search_read', [], {
    domain: [['engagement_id', '=', programme], ['kind', '=', 'document'], ['final_state', '!=', 'withdrawn'], ...(said ? [['name', 'ilike', said]] : [])],
    specification: { name: {}, write_date: {}, write_uid: { fields: { display_name: {} } }, final_state: {} },
    order: 'write_date desc, id desc',
    limit,
  });
  return { lines: page.records.map(lineOf), total: page.length };
}

export async function readDocument(account: Account, id: number): Promise<DocumentBody> {
  const rows = await rpc<Raw[]>(account, MODEL, 'web_read', [[id]], {
    specification: { name: {}, body: {}, write_date: {}, write_uid: { fields: { display_name: {} } }, final_state: {}, engagement_id: { fields: { display_name: {} } } },
  });
  const row = rows[0];
  if (!row) throw new Error('missing');
  return { ...lineOf(row), body: row.body || '', programme: row.engagement_id ? row.engagement_id.id : 0, programmeName: row.engagement_id ? row.engagement_id.display_name : '' };
}

export type FoundDocument = { id: number; name: string; programme: string };

export async function findDocuments(account: Account, search: string, limit = 20): Promise<FoundDocument[]> {
  const said = search.trim();
  const page = await rpc<{ records: { id: number; name: string; engagement_id: Named }[] }>(account, MODEL, 'web_search_read', [], {
    domain: [['kind', '=', 'document'], ['final_state', '!=', 'withdrawn'], ...(said ? [['name', 'ilike', said]] : [])],
    specification: { name: {}, engagement_id: { fields: { display_name: {} } } },
    order: 'write_date desc, id desc',
    limit,
  });
  return page.records.map((row) => ({ id: row.id, name: row.name, programme: row.engagement_id ? row.engagement_id.display_name : '' }));
}

export function documentUrl(origin: string, id: number): string {
  return `${origin}/odoo/${MODEL}/${id}`;
}

export function documentIdOf(href: string, origin: string): number | null {
  if (!origin || !href.startsWith(`${origin}/odoo/${MODEL}/`)) return null;
  const found = /^(\d+)(?:[?#].*)?$/.exec(href.slice(origin.length + `/odoo/${MODEL}/`.length));
  return found ? Number(found[1]) : null;
}

const titleWords = 60;

export function documentTitle(author: string, text: string): string {
  const line = text.split('\n').map((one) => one.trim()).find(Boolean) ?? '';
  const words = line.length > titleWords ? `${line.slice(0, titleWords).trimEnd()}…` : line;
  return author ? `${author}: ${words}` : words;
}

function odooTime(ms: number): string {
  return new Date(ms).toISOString().slice(0, 19).replace('T', ' ');
}

export async function saveAsDocument(account: Account, programme: number, said: { author: string; text: string; at: number }): Promise<number> {
  const ids = await rpc<number[]>(account, MODEL, 'create', [
    [{ engagement_id: programme, kind: 'document', name: documentTitle(said.author, said.text), body: said.text, ...(said.at ? { occurred_at: odooTime(said.at) } : {}) }],
  ]);
  return ids[0];
}

export function initialsOf(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join('');
}
