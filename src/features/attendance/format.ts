import type { Colors } from '../../theme';
import type { IconName } from '../../ui/icons';
import { utcMs, type DayStatus } from './api';

type Tone = 'ok' | 'warn' | 'danger' | 'neutral' | 'select';

export const statusChip: Record<DayStatus, { tone: Tone; key: string } | null> = {
  present: { tone: 'ok', key: 'attendance.status.present' },
  late: { tone: 'warn', key: 'attendance.status.late' },
  pending: { tone: 'warn', key: 'attendance.status.pending' },
  leave: { tone: 'select', key: 'attendance.status.leave' },
  absent: { tone: 'danger', key: 'attendance.status.absent' },
  off: { tone: 'neutral', key: 'attendance.status.off' },
  upcoming: null,
};

export const dayMark: Record<DayStatus, { tone: Tone; icon: IconName | null }> = {
  present: { tone: 'ok', icon: 'check' },
  late: { tone: 'warn', icon: 'clock' },
  pending: { tone: 'warn', icon: 'hourglass' },
  leave: { tone: 'select', icon: 'vacation' },
  absent: { tone: 'danger', icon: 'close' },
  off: { tone: 'neutral', icon: 'minus' },
  upcoming: { tone: 'neutral', icon: null },
};

export function band(colors: Colors, tone: Tone): { fill: string; ink: string } {
  return {
    ok: { fill: colors.okBand, ink: colors.okInk },
    warn: { fill: colors.warnBand, ink: colors.warnInk },
    danger: { fill: colors.dangerBand, ink: colors.dangerInk },
    neutral: { fill: colors.neutralBand, ink: colors.neutralInk },
    select: { fill: colors.select, ink: colors.selectInk },
  }[tone];
}

function zoned(locale: string, options: Intl.DateTimeFormatOptions, tz: string): Intl.DateTimeFormat {
  try {
    return new Intl.DateTimeFormat(locale, { ...options, timeZone: tz });
  } catch {
    return new Intl.DateTimeFormat(locale, options);
  }
}

export function clockAt(ms: number, tz: string, locale: string): string {
  return zoned(locale, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }, tz).format(new Date(ms));
}

export function clockOf(stamp: string, tz: string, locale: string): string {
  return clockAt(utcMs(stamp), tz, locale);
}

export function shiftClock(value: string, locale: string): string {
  const [hour, minute] = value.split(':').map(Number);
  if (!Number.isFinite(hour) || !Number.isFinite(minute)) return value;
  return new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'UTC' }).format(new Date(Date.UTC(2000, 0, 1, hour, minute)));
}

function dayDate(iso: string): Date {
  return new Date(`${iso}T00:00:00Z`);
}

export function longDay(iso: string, locale: string): string {
  return new Intl.DateTimeFormat(locale, { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(dayDate(iso));
}

export function shortDay(iso: string, locale: string): string {
  return new Intl.DateTimeFormat(locale, { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }).format(dayDate(iso));
}

export function weekday(iso: string, locale: string): string {
  return new Intl.DateTimeFormat(locale, { weekday: 'short', timeZone: 'UTC' }).format(dayDate(iso)).replace(/\.$/, '');
}

export function dayNumber(iso: string): string {
  return String(Number(iso.slice(8, 10)));
}

export function monthTitle(year: number, month: number, locale: string): string {
  return new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(Date.UTC(year, month, 1)));
}

export function span(from: string, to: string, locale: string): string {
  if (from === to) return new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(dayDate(from));
  const sameMonth = from.slice(0, 7) === to.slice(0, 7);
  const first = new Intl.DateTimeFormat(locale, sameMonth ? { day: 'numeric', timeZone: 'UTC' } : { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(dayDate(from));
  const last = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(dayDate(to));
  return `${first}–${last}`;
}

export function distance(metres: number, locale: string): string {
  if (metres < 1000) return `${Math.round(metres)} m`;
  return `${new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(metres / 1000)} km`;
}

export function amount(value: number, locale: string): string {
  return new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(value);
}

export function monthRange(year: number, month: number): { from: string; to: string } {
  const last = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const pad = (value: number) => String(value).padStart(2, '0');
  return { from: `${year}-${pad(month + 1)}-01`, to: `${year}-${pad(month + 1)}-${pad(last)}` };
}
