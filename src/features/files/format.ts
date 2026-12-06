import type { Colors } from '../../theme';
import type { IconName } from '../../ui/icons';
import { kindOf, type FileItem } from './api';
import { dateFormat, numberFormat } from '../../i18n/intlCache';

const units = ['B', 'KB', 'MB', 'GB'];

export function sizeText(bytes: number, locale: string): string {
  let value = Math.max(0, bytes);
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  const digits = unit === 0 || value >= 100 ? 0 : 1;
  return `${numberFormat(locale, { maximumFractionDigits: digits }).format(value)} ${units[unit]}`;
}

export type When = { kind: 'today'; time: string } | { kind: 'yesterday' } | { kind: 'weekday'; name: string } | { kind: 'date'; date: string };

function dayStart(at: Date): number {
  return new Date(at.getFullYear(), at.getMonth(), at.getDate()).getTime();
}

export function whenOf(stamp: string | null, now: Date, locale: string): When | null {
  if (!stamp) return null;
  const at = new Date(`${stamp.replace(' ', 'T')}Z`);
  if (Number.isNaN(at.getTime())) return null;
  const days = Math.round((dayStart(now) - dayStart(at)) / 86_400_000);
  if (days <= 0) {
    const parts = dateFormat(locale, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(at);
    const hour = parts.find((part) => part.type === 'hour')?.value ?? '';
    const minute = parts.find((part) => part.type === 'minute')?.value ?? '';
    return { kind: 'today', time: `${hour}.${minute}` };
  }
  if (days === 1) return { kind: 'yesterday' };
  if (days < 7) return { kind: 'weekday', name: dateFormat(locale, { weekday: 'long' }).format(at) };
  return { kind: 'date', date: dateFormat(locale, at.getFullYear() === now.getFullYear() ? { day: 'numeric', month: 'short' } : { day: 'numeric', month: 'short', year: 'numeric' }).format(at) };
}

export type Tile = { icon: IconName; fill: keyof Colors; ink: keyof Colors };

export function tileOf(file: Pick<FileItem, 'name' | 'mimetype'>): Tile {
  switch (kindOf(file)) {
    case 'pdf':
      return { icon: 'pdf', fill: 'dangerBand', ink: 'dangerInk' };
    case 'sheet':
      return { icon: 'docTable', fill: 'okBand', ink: 'okInk' };
    case 'image':
      return { icon: 'image', fill: 'neutralBand', ink: 'neutralInk' };
    case 'text':
      return { icon: 'doc', fill: 'neutralBand', ink: 'neutralInk' };
    default:
      return { icon: 'file', fill: 'neutralBand', ink: 'neutralInk' };
  }
}

export const folderTile: Tile = { icon: 'folder', fill: 'select', ink: 'selectInk' };
