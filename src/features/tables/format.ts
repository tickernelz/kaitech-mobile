import { localStamp } from '../calendar/time';
import { toneOfStatus, type TableTone } from '../reader/TableReader';
import type { Column, Row, TableInfo, Value } from './api';
import { dateFormat, numberFormat } from '../../i18n/intlCache';

export type Words = { yes: string; no: string };

function named(value: { id: number; name: string } | { id: number; name: string }[]): string {
  return Array.isArray(value) ? value.map((one) => one.name).filter(Boolean).join(', ') : value.name;
}

export function cellText(column: Column, value: Value | undefined, locale: string, zone: string, words: Words): string {
  if (value === undefined || value === null) return '';
  if (typeof value === 'object') return named(value);
  if (typeof value === 'boolean') return column.type === 'boolean' ? (value ? words.yes : words.no) : '';
  if (typeof value === 'number') {
    if (column.type === 'integer') return numberFormat(locale, { maximumFractionDigits: 0 }).format(value);
    return numberFormat(locale, { maximumFractionDigits: 2, minimumFractionDigits: column.type === 'monetary' ? 2 : 0 }).format(value);
  }
  if (column.type === 'selection') return column.selection?.find(([key]) => key === value)?.[1] ?? value;
  if (column.type === 'date') return dateFormat(locale, { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${value}T00:00:00Z`));
  if (column.type === 'datetime') {
    const local = localStamp(zone, value);
    const day = dateFormat(locale, { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${local.slice(0, 10)}T00:00:00Z`));
    return `${day} ${local.slice(11, 16).replace(':', '.')}`;
  }
  return value;
}

export function statusColumn(table: Pick<TableInfo, 'columns' | 'kanban'>): Column | null {
  const byGroup = table.kanban ? table.columns.find((column) => column.name === table.kanban?.groupBy && column.type === 'selection') : undefined;
  return byGroup ?? table.columns.find((column) => column.type === 'selection' || column.widget === 'badge') ?? null;
}

export type ListShape = { shown: Column[]; status: Column | null };

export function listShape(table: Pick<TableInfo, 'columns' | 'kanban'>, room = 2): ListShape {
  const status = statusColumn(table);
  const shown = table.columns.filter((column) => column !== status && column.type !== 'html' && column.type !== 'text').slice(0, room);
  return { shown: shown.length ? shown : table.columns.filter((column) => column !== status).slice(0, room), status };
}

export function statusTone(label: string): TableTone {
  return toneOfStatus(label);
}

export function rowDay(row: Row, field: string, zone: string): string | null {
  const value = row.values[field];
  if (typeof value !== 'string' || value.length < 10) return null;
  return value.length > 10 ? localStamp(zone, value).slice(0, 10) : value;
}

export function rowsByDay(rows: Row[], table: Pick<TableInfo, 'calendar'>, zone: string): Map<string, Row[]> {
  const days = new Map<string, Row[]>();
  if (!table.calendar) return days;
  for (const row of rows) {
    const day = rowDay(row, table.calendar.dateStart, zone);
    if (!day) continue;
    const held = days.get(day);
    if (held) held.push(row);
    else days.set(day, [row]);
  }
  return days;
}
