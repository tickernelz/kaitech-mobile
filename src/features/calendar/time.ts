import type { AgendaItem } from './api';
import { dateFormat } from '../../i18n/intlCache';

const dayMs = 86_400_000;

export function deviceZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
}

export function clockIn(zone: string, at: Date): string {
  const parts: Record<string, string> = {};
  try {
    const format = dateFormat('en-GB', {
      timeZone: zone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
    });
    for (const part of format.formatToParts(at)) parts[part.type] = part.value;
  } catch {
    const two = (value: number) => String(value).padStart(2, '0');
    Object.assign(parts, {
      year: String(at.getFullYear()),
      month: two(at.getMonth() + 1),
      day: two(at.getDate()),
      hour: two(at.getHours()),
      minute: two(at.getMinutes()),
      second: two(at.getSeconds()),
    });
  }
  return `${parts.year}-${parts.month}-${parts.day} ${parts.hour}:${parts.minute}:${parts.second}`;
}

function utcOf(stamp: string): number {
  return Date.parse(`${stamp.replace(' ', 'T')}Z`);
}

function dayStamp(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

export function addDays(day: string, count: number): string {
  return dayStamp(utcOf(`${day} 00:00:00`) + count * dayMs);
}

export function weekdayOf(day: string): number {
  return (new Date(utcOf(`${day} 00:00:00`)).getUTCDay() + 6) % 7;
}

export function weekOf(day: string): string[] {
  const monday = addDays(day, -weekdayOf(day));
  return Array.from({ length: 7 }, (_, index) => addDays(monday, index));
}

export function todayIn(zone: string, now: Date = new Date()): string {
  return clockIn(zone, now).slice(0, 10);
}

export function localStamp(zone: string, utc: string): string {
  const ms = utcOf(utc);
  return Number.isNaN(ms) ? utc : clockIn(zone, new Date(ms));
}

export function dayOfItem(item: Pick<AgendaItem, 'start' | 'allDay'>, zone: string): string {
  return item.allDay ? item.start.slice(0, 10) : localStamp(zone, item.start).slice(0, 10);
}

export function daysOfItem(item: Pick<AgendaItem, 'start' | 'stop' | 'allDay'>, zone: string): string[] {
  const first = dayOfItem(item, zone);
  const lastStamp = item.allDay ? item.stop.slice(0, 10) : localStamp(zone, item.stop);
  const last = !item.allDay && lastStamp.endsWith('00:00:00') && lastStamp.slice(0, 10) > first ? addDays(lastStamp.slice(0, 10), -1) : lastStamp.slice(0, 10);
  const days = [first];
  while (days.length < 62 && days[days.length - 1] < last) days.push(addDays(days[days.length - 1], 1));
  return days;
}

export function clockOf(item: Pick<AgendaItem, 'start' | 'allDay'>, zone: string): string {
  return item.allDay ? '' : localStamp(zone, item.start).slice(11, 16).replace(':', '.');
}

export function zoneToUtc(day: string, clock: string, zone: string): string {
  const wanted = utcOf(`${day} ${clock}:00`);
  let guess = wanted;
  for (let pass = 0; pass < 2; pass += 1) {
    const shown = utcOf(clockIn(zone, new Date(guess)));
    guess += wanted - shown;
  }
  return new Date(guess).toISOString().slice(0, 19).replace('T', ' ');
}

export function itemsByDay(items: AgendaItem[], zone: string): Map<string, AgendaItem[]> {
  const days = new Map<string, AgendaItem[]>();
  for (const item of items) {
    for (const day of daysOfItem(item, zone)) {
      const held = days.get(day);
      if (held) held.push(item);
      else days.set(day, [item]);
    }
  }
  for (const held of days.values()) held.sort((a, b) => Number(b.allDay) - Number(a.allDay) || a.start.localeCompare(b.start) || a.key.localeCompare(b.key));
  return days;
}

export const slots = Array.from({ length: 36 }, (_, index) => {
  const minutes = 6 * 60 + index * 30;
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
});

export function laterSlot(clock: string): string {
  return slots.find((slot) => slot > clock) ?? '23:30';
}
