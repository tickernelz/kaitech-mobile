import type { IconName } from '../../ui/icons';
import type { ApprovalItem } from '../approvals/api';
import type { Activity } from '../activity/odoo';
import { daysUntil } from '../activity/odoo';
import type { TicketRow } from '../chat/tickets';
import type { BriefingItem } from '../discovery/api';

export type Waiting =
  | { kind: 'approval'; key: string; item: ApprovalItem; title: string; detail: string }
  | { kind: 'ticket'; key: string; row: TicketRow; title: string; detail: string }
  | { kind: 'briefing'; key: string; item: BriefingItem; icon: IconName; title: string; detail: string };

const waitingKinds = new Set(['card', 'coworker_asks', 'answer', 'chase']);
const briefingIcons: Record<string, IconName> = { card: 'decision', coworker_asks: 'chatHelp', answer: 'chat', chase: 'history' };

export function homeWaiting(approvals: ApprovalItem[], approvalLabel: string, tickets: TicketRow[], items: BriefingItem[]): Waiting[] {
  const fromApprovals: Waiting[] = approvals
    .filter((item) => item.needsMe)
    .map((item) => ({ kind: 'approval', key: `approval-${item.source}-${item.id}`, item, title: item.title, detail: [approvalLabel, item.summary].filter(Boolean).join(' · ') }));
  const fromTickets: Waiting[] = tickets.map((row) => ({
    kind: 'ticket',
    key: `ticket-${row.id}`,
    row,
    title: row.name,
    detail: [row.number, row.thread].filter(Boolean).join(' · '),
  }));
  const fromBriefing: Waiting[] = items
    .filter((item) => waitingKinds.has(item.kind))
    .map((item, index) => ({
      kind: 'briefing',
      key: `brief-${item.kind}-${item.packet_id ?? item.conversation_id ?? item.engagement_id}-${index}`,
      item,
      icon: briefingIcons[item.kind] ?? 'decision',
      title: item.headline,
      detail: item.engagement,
    }));
  return [...fromApprovals, ...fromTickets, ...fromBriefing];
}

const nearDays = 1;
const failureModels = new Set(['ck.mom.recording']);

export function isSystemFailure(activity: Activity): boolean {
  return failureModels.has(activity.resModel);
}

function near(activity: Activity, today: Date): boolean {
  const days = daysUntil(activity.deadline, today);
  return days !== null && days <= nearDays;
}

export function nearDeadlines(activities: Activity[], today: Date): Activity[] {
  return activities.filter((activity) => !isSystemFailure(activity) && near(activity, today));
}

export function nearFailures(activities: Activity[], today: Date): Activity[] {
  return activities.filter((activity) => isSystemFailure(activity) && near(activity, today));
}
