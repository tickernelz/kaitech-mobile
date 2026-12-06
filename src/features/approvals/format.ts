import type { IconName } from '../../ui/icons';
import type { ApprovalItem, Box, StepState } from './api';

export type Tone = 'neutral' | 'ok' | 'warn' | 'danger';
export type ChipText = { key: string; values?: Record<string, string | number> };
export type RowView = { icon: IconName; tone: 'warn' | 'neutral'; chip: { tone: Tone; text: ChipText }; meta: { kind: 'when'; at: string | null } | { kind: 'step'; text: ChipText } };
export type Section = { key: 'mine' | 'running' | 'all'; data: ApprovalItem[] };

const icons: Record<string, IconName> = { leave: 'vacation', attendance: 'timeEdit', contract: 'contract', purchase: 'table' };

export function sourceIcon(source: string): IconName {
  return icons[source] ?? 'approval';
}

function stateChip(item: ApprovalItem): { tone: Tone; text: ChipText } {
  if (item.state === 'approved') return { tone: 'ok', text: { key: 'approvals.state.approved' } };
  if (item.state === 'rejected') return { tone: 'danger', text: { key: 'approvals.state.rejected' } };
  if (item.state === 'cancelled') return { tone: 'neutral', text: { key: 'approvals.state.cancelled' } };
  if (item.needsMe) return { tone: 'warn', text: { key: 'approvals.state.needsMe' } };
  if (item.stage) return { tone: 'neutral', text: { key: 'approvals.state.at', values: { stage: item.stage.label } } };
  return { tone: 'neutral', text: { key: 'approvals.state.waiting' } };
}

export function rowView(item: ApprovalItem, box: Box): RowView {
  const chip = stateChip(item);
  const tone = item.state === 'waiting' && item.needsMe ? 'warn' : 'neutral';
  const running = item.state === 'waiting' && !item.needsMe && item.stage !== null && item.stage.steps > 1;
  const meta: RowView['meta'] = running
    ? { kind: 'step', text: { key: 'approvals.step', values: { step: item.stage!.step, steps: item.stage!.steps } } }
    : { kind: 'when', at: box === 'done' ? (item.decidedAt ?? item.submittedAt) : item.submittedAt };
  return { icon: sourceIcon(item.source), tone, chip, meta };
}

export function sectionsOf(items: ApprovalItem[], box: Box): Section[] {
  if (box !== 'waiting') return items.length ? [{ key: 'all', data: items }] : [];
  const mine = items.filter((item) => item.needsMe);
  const running = items.filter((item) => !item.needsMe);
  return [...(mine.length ? [{ key: 'mine' as const, data: mine }] : []), ...(running.length ? [{ key: 'running' as const, data: running }] : [])];
}

export function mergeItems(first: ApprovalItem[], more: ApprovalItem[]): ApprovalItem[] {
  const seen = new Set(first.map((item) => `${item.source}:${item.id}`));
  return [...first, ...more.filter((item) => !seen.has(`${item.source}:${item.id}`))];
}

const dayMs = 24 * 60 * 60 * 1000;

function startOfDay(ms: number): number {
  const day = new Date(ms);
  day.setHours(0, 0, 0, 0);
  return day.getTime();
}

export type When = { kind: 'today'; time: string } | { kind: 'days'; days: number; time: string } | { kind: 'date'; date: string; time: string };

export function whenOf(at: string | null, now: number, locale: string): When | null {
  if (!at) return null;
  const ms = Date.parse(at);
  if (Number.isNaN(ms)) return null;
  const time = new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit' }).format(ms);
  const days = Math.round((startOfDay(now) - startOfDay(ms)) / dayMs);
  if (days <= 0) return { kind: 'today', time };
  if (days < 7) return { kind: 'days', days, time };
  const date = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', ...(new Date(ms).getFullYear() === new Date(now).getFullYear() ? {} : { year: 'numeric' }) }).format(ms);
  return { kind: 'date', date, time };
}

export const stepChip: Record<StepState, { tone: Tone; key: string }> = {
  done: { tone: 'ok', key: 'approvals.flow.done' },
  current: { tone: 'warn', key: 'approvals.flow.current' },
  next: { tone: 'neutral', key: 'approvals.flow.next' },
  rejected: { tone: 'danger', key: 'approvals.flow.rejected' },
  skipped: { tone: 'neutral', key: 'approvals.flow.skipped' },
};
