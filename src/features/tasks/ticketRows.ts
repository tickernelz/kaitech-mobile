import type { TicketRow, TicketState } from '../chat/tickets';

export const sectionOrder = ['blocked', 'progress', 'draft', 'closed'] as const;
export type SectionKey = (typeof sectionOrder)[number];
export type StateFilter = 'all' | SectionKey;
export type TicketFilter = { state: StateFilter; thread: string; agent: string };
export const noFilter: TicketFilter = { state: 'all', thread: '', agent: '' };

export function sectionOf(state: TicketState): SectionKey {
  return state === 'done' || state === 'cancelled' ? 'closed' : state;
}

function folded(text: string): string {
  return text.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

export function matches(row: TicketRow, query: string, filter: TicketFilter): boolean {
  if (filter.state !== 'all' && sectionOf(row.state) !== filter.state) return false;
  if (filter.thread && row.thread !== filter.thread) return false;
  if (filter.agent && row.agent !== filter.agent) return false;
  const words = folded(query).split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const haystack = folded(`${row.number} ${row.number.replace(/\D/g, '')} ${row.name}`);
  return words.every((word) => haystack.includes(word));
}

export function ticketSections(rows: TicketRow[], query: string, filter: TicketFilter): { key: SectionKey; data: TicketRow[] }[] {
  const grouped = new Map<SectionKey, TicketRow[]>();
  for (const row of rows) {
    if (!matches(row, query, filter)) continue;
    const key = sectionOf(row.state);
    grouped.set(key, [...(grouped.get(key) ?? []), row]);
  }
  return sectionOrder
    .filter((key) => grouped.has(key))
    .map((key) => ({ key, data: [...(grouped.get(key) ?? [])].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt) || b.id - a.id) }));
}

export function mergeRows(current: TicketRow[], more: TicketRow[]): TicketRow[] {
  const seen = new Set(current.map((row) => row.id));
  return [...current, ...more.filter((row) => !seen.has(row.id))];
}

export function patchRow(rows: TicketRow[], next: TicketRow): TicketRow[] {
  return rows.some((row) => row.id === next.id) ? rows.map((row) => (row.id === next.id ? next : row)) : rows;
}

export function dropRow(rows: TicketRow[], id: number): TicketRow[] {
  return rows.filter((row) => row.id !== id);
}

export function choicesOf(rows: TicketRow[], field: 'thread' | 'agent'): string[] {
  return [...new Set(rows.map((row) => row[field]).filter(Boolean))].sort((a, b) => a.localeCompare(b));
}
