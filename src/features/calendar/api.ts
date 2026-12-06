import { ApiError, bearer } from '../../api/odoo';
import type { Account } from '../../auth/oauth';
import { isRecord, list, namedFrom, present, str, text, whole, type Named } from '../../api/shape';

export type Answer = 'accepted' | 'declined' | 'tentative' | 'needsAction';
export type ItemKind = 'meeting' | 'task';

export type AgendaItem = {
  key: string;
  kind: ItemKind;
  eventId: number | null;
  taskId: number | null;
  title: string;
  start: string;
  stop: string;
  allDay: boolean;
  location: string;
  videocallUrl: string | null;
  attendeeCount: number;
  myAnswer: Answer | null;
  organizer: Named | null;
  meetingId: number | null;
  engagementId: number | null;
  canRecord: boolean;
  project: Named | null;
};

export type Attendee = { partnerId: number; name: string; answer: Answer };
export type EventDetail = AgendaItem & { description: string; attendees: Attendee[] };
export type Agenda = { items: AgendaItem[]; tz: string };
export type Person = { partnerId: number; name: string };

const answers = new Set<string>(['accepted', 'declined', 'tentative', 'needsAction']);

function answerOf(value: unknown): Answer | null {
  return answers.has(str(value)) ? (value as Answer) : null;
}

export function itemFrom(value: unknown): AgendaItem | null {
  if (!isRecord(value)) return null;
  const key = text(value.key);
  const start = text(value.start);
  if (!key || !start) return null;
  return {
    key,
    kind: value.kind === 'task' ? 'task' : 'meeting',
    eventId: whole(value.event_id),
    taskId: whole(value.task_id),
    title: str(value.title),
    start,
    stop: text(value.stop) ?? start,
    allDay: value.all_day === true,
    location: str(value.location),
    videocallUrl: text(value.videocall_url),
    attendeeCount: whole(value.attendee_count) ?? 0,
    myAnswer: answerOf(value.my_answer),
    organizer: namedFrom(value.organizer),
    meetingId: whole(value.meeting_id),
    engagementId: whole(value.engagement_id),
    canRecord: value.can_record === true,
    project: namedFrom(value.project),
  };
}

export function agendaFrom(value: unknown): Agenda {
  const raw = isRecord(value) ? value : {};
  return { items: list(raw.items).map(itemFrom).filter(present), tz: text(raw.tz) ?? 'UTC' };
}

export function detailFrom(value: unknown): EventDetail {
  const raw = isRecord(value) && isRecord(value.event) ? value.event : null;
  const item = itemFrom(raw);
  if (!raw || !item) throw new ApiError('unknown', 200);
  return {
    ...item,
    description: str(raw.description),
    attendees: list(raw.attendees)
      .map((one) => {
        if (!isRecord(one)) return null;
        const partnerId = whole(one.partner_id);
        return partnerId === null ? null : { partnerId, name: str(one.name), answer: answerOf(one.answer) ?? 'needsAction' };
      })
      .filter(present),
  };
}

export function agendaPath(start: string, end: string): string {
  return `calendar.${start}.${end}`;
}

export function eventPath(id: number): string {
  return `calendar.event.${id}`;
}

export async function readAgenda(account: Account, start: string, end: string): Promise<Agenda> {
  return agendaFrom(await bearer<unknown>(account, '/kaitech_mobile/calendar', { query: { start, end } }));
}

export async function readEvent(account: Account, id: number): Promise<EventDetail> {
  return detailFrom(await bearer<unknown>(account, `/kaitech_mobile/calendar/events/${id}`));
}

export async function answerEvent(account: Account, id: number, answer: Exclude<Answer, 'needsAction'>): Promise<EventDetail> {
  return detailFrom(await bearer<unknown>(account, `/kaitech_mobile/calendar/events/${id}/answer`, { method: 'POST', body: { answer } }));
}

export type NewEvent = { title: string; start: string; stop: string; allDay: boolean; location: string; description: string; partnerIds: number[] };

export async function createEvent(account: Account, event: NewEvent, key: string): Promise<EventDetail> {
  const body: Record<string, unknown> = { title: event.title, start: event.start, stop: event.stop, all_day: event.allDay, key };
  if (event.location) body.location = event.location;
  if (event.description) body.description = event.description;
  if (event.partnerIds.length) body.partner_ids = event.partnerIds;
  return detailFrom(await bearer<unknown>(account, '/kaitech_mobile/calendar/events', { method: 'POST', body }));
}

export async function findPeople(account: Account, q: string): Promise<Person[]> {
  const answer = await bearer<unknown>(account, '/kaitech_mobile/calendar/people', { query: { q, limit: 20 } });
  const raw = isRecord(answer) ? answer : {};
  return list(raw.people)
    .map((one) => {
      if (!isRecord(one)) return null;
      const partnerId = whole(one.partner_id);
      return partnerId === null ? null : { partnerId, name: str(one.name) };
    })
    .filter(present);
}
