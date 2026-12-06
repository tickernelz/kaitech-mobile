import type { IconName } from '../../ui/icons';
import type { Clause, ContractStatus, ContractSummary } from './api';

export type Tone = 'neutral' | 'ok' | 'warn';
export type StatusView = { icon: IconName; tile: 'warn' | 'neutral'; tone: Tone; chip: string };

export const endingSoonDays = 30;
const dayMs = 86_400_000;

export function dayOf(value: string | null): Date | null {
  const parts = value ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(value) : null;
  return parts ? new Date(Number(parts[1]), Number(parts[2]) - 1, Number(parts[3])) : null;
}

export function daysLeft(contract: Pick<ContractSummary, 'dateEnd'>, now: Date): number | null {
  const end = dayOf(contract.dateEnd);
  if (!end) return null;
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((end.getTime() - today.getTime()) / dayMs);
}

export function endingSoon(contract: Pick<ContractSummary, 'status' | 'dateEnd'>, now: Date): boolean {
  const left = daysLeft(contract, now);
  return contract.status === 'active' && left !== null && left >= 0 && left <= endingSoonDays;
}

const chips: Record<ContractStatus, Tone> = { to_sign: 'warn', revision_requested: 'warn', active: 'ok', ended: 'neutral', cancelled: 'neutral' };

export function statusView(contract: Pick<ContractSummary, 'status' | 'dateEnd'>, now: Date): StatusView {
  const waiting = contract.status === 'to_sign' || contract.status === 'revision_requested';
  if (endingSoon(contract, now)) return { icon: 'doc', tile: 'neutral', tone: 'warn', chip: 'contracts.status.ending' };
  return { icon: waiting ? 'contract' : 'doc', tile: waiting ? 'warn' : 'neutral', tone: chips[contract.status], chip: `contracts.status.${contract.status}` };
}

export function rowDate(contract: ContractSummary): { key: 'contracts.until' | 'contracts.on'; value: string } | null {
  if (contract.status === 'to_sign' && contract.signDeadline) return { key: 'contracts.until', value: contract.signDeadline };
  if (contract.statusDate) return { key: 'contracts.on', value: contract.statusDate };
  return null;
}

export function shortDay(value: string | null, locale: string, now: Date): string {
  const day = dayOf(value);
  if (!day) return '';
  const year = day.getFullYear() === now.getFullYear() ? undefined : 'numeric';
  return new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', ...(year ? { year } : {}) }).format(day);
}

export function longDay(value: string | null, locale: string): string {
  const day = dayOf(value);
  return day ? new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long', year: 'numeric' }).format(day) : '';
}

export function shortMoment(value: string | null, locale: string, now: Date): string {
  if (!value) return '';
  const at = new Date(value);
  if (Number.isNaN(at.getTime())) return '';
  const year = at.getFullYear() === now.getFullYear() ? undefined : 'numeric';
  return new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', ...(year ? { year } : {}) }).format(at);
}

export function fullMoment(value: string | null, locale: string): string {
  if (!value) return '';
  const at = new Date(value);
  if (Number.isNaN(at.getTime())) return '';
  return new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(at);
}

export function secondsUntil(value: string | null, now: number): number {
  if (!value) return 0;
  const at = Date.parse(value);
  return Number.isNaN(at) ? 0 : Math.max(0, Math.ceil((at - now) / 1000));
}

export function clock(seconds: number, language: 'en' | 'id'): string {
  const minutes = Math.floor(seconds / 60);
  const rest = String(seconds % 60).padStart(2, '0');
  return language === 'id' ? `${String(minutes).padStart(2, '0')}.${rest}` : `${minutes}:${rest}`;
}

export function digitsOf(typed: string, length: number): string {
  return typed.replace(/\D/g, '').slice(0, length);
}

export function revisionReason(clause: Clause | null, note: string): string {
  const said = note.trim();
  if (!clause) return said;
  const part = clause.title ? `${clause.number}. ${clause.title}` : String(clause.number);
  return said ? `${part}: ${said}` : part;
}

export function clauseMatches(clauses: Clause[], query: string): number[] {
  const words = query.trim().toLowerCase();
  if (!words) return [];
  return clauses.flatMap((clause, index) => (`${clause.title}\n${clause.body}`.toLowerCase().includes(words) ? [index] : []));
}

export function strokePath(points: readonly number[]): string {
  'worklet';
  const count = points.length / 2;
  if (count < 1) return '';
  const x0 = points[0].toFixed(1);
  const y0 = points[1].toFixed(1);
  if (count === 1) return `M${x0} ${y0}l0.1 0`;
  let d = `M${x0} ${y0}`;
  for (let i = 1; i < count - 1; i += 1) {
    const x = points[i * 2];
    const y = points[i * 2 + 1];
    const mx = (x + points[i * 2 + 2]) / 2;
    const my = (y + points[i * 2 + 3]) / 2;
    d += `Q${x.toFixed(1)} ${y.toFixed(1)} ${mx.toFixed(1)} ${my.toFixed(1)}`;
  }
  d += `L${points[count * 2 - 2].toFixed(1)} ${points[count * 2 - 1].toFixed(1)}`;
  return d;
}

export function inkLength(strokes: readonly (readonly number[])[]): number {
  let total = 0;
  for (const points of strokes) {
    for (let i = 2; i < points.length; i += 2) total += Math.hypot(points[i] - points[i - 2], points[i + 1] - points[i - 1]);
  }
  return total;
}

export const minInk = 40;
