import { ApiError, bearer, bearerForm, type FormFile } from '../../api/odoo';
import type { Account } from '../../auth/oauth';

export type Direction = 'in' | 'out';
export type Review = 'none' | 'pending' | 'reviewed';
export type DayStatus = 'present' | 'late' | 'pending' | 'leave' | 'absent' | 'off' | 'upcoming';
export type Verdict = 'inside' | 'outside' | 'inaccurate' | 'mocked' | 'stale';
export type CorrectionState = 'pending' | 'approved' | 'refused' | 'withdrawn';

export type Site = { id: number; name: string };
export type Office = Site & { latitude: number; longitude: number; radius: number };
export type Person = { userId: number | null; name: string };
export type Attendance = {
  id: number;
  checkIn: string;
  checkOut: string | null;
  workedHours: number;
  lateMinutes: number;
  inSite: Site | null;
  inDistance: number | null;
  outSite: Site | null;
  outDistance: number | null;
  fromCorrection: boolean;
  review: Review;
};
export type Shift = { name: string; start: string; end: string; tolerance: number };
export type Correction = {
  id: number;
  direction: Direction;
  requestedAt: string;
  reason: string;
  state: CorrectionState;
  approvers: Person[];
  decidedBy: Person | null;
  decidedAt: string | null;
  refuseReason: string | null;
  attendanceId: number | null;
};
export type Day = { date: string; status: DayStatus };
export type Today = {
  serverTime: string;
  tz: string;
  date: string;
  employee: string;
  next: Direction;
  today: Attendance[];
  shift: Shift | null;
  week: Day[];
  sites: Office[];
  corrections: Correction[];
  skewMs: number;
};
export type Located = {
  verdict: Verdict;
  direction: Direction;
  site: Site | null;
  distance: number;
  radius: number;
  accuracy: number;
  serverTime: string;
  token: string | null;
  expiresIn: number;
};
export type Punched = { attendance: Attendance; next: Direction };
export type HistoryDay = Day & { attendances: Attendance[]; corrections: Correction[] };
export type Position = { latitude: number; longitude: number; accuracy: number; mocked: boolean; fixedAt: string };

export const todayPath = 'attendance.today';

export function employeeMissing(error: unknown): boolean {
  return error instanceof ApiError && error.code === 'employee_missing';
}

export function attendanceAbsent(error: unknown): boolean {
  return error instanceof ApiError && error.status === 404;
}
export const reasonLimit = 500;

const statuses = new Set<string>(['present', 'late', 'pending', 'leave', 'absent', 'off', 'upcoming']);
const verdicts = new Set<string>(['inside', 'outside', 'inaccurate', 'mocked', 'stale']);
const correctionStates = new Set<string>(['pending', 'approved', 'refused', 'withdrawn']);
const reviews = new Set<string>(['none', 'pending', 'reviewed']);
const moment = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/;
const day = /^\d{4}-\d{2}-\d{2}$/;

type Raw = Record<string, unknown>;

function isRecord(value: unknown): value is Raw {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function str(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function text(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value : null;
}

function whole(value: unknown): number | null {
  return typeof value === 'number' && Number.isInteger(value) ? value : null;
}

function num(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function list(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function stamp(value: unknown): string | null {
  return typeof value === 'string' && moment.test(value) ? value : null;
}

function direction(value: unknown): Direction | null {
  return value === 'in' || value === 'out' ? value : null;
}

export function utcMs(value: string): number {
  return Date.parse(`${value.replace(' ', 'T')}Z`);
}

export function utcStamp(ms: number): string {
  return new Date(ms).toISOString().slice(0, 19).replace('T', ' ');
}

function siteFrom(value: unknown): Site | null {
  if (!isRecord(value)) return null;
  const id = whole(value.id);
  return id === null ? null : { id, name: str(value.name) };
}

function officeFrom(value: unknown): Office | null {
  const site = siteFrom(value);
  if (!site || !isRecord(value)) return null;
  const latitude = num(value.latitude);
  const longitude = num(value.longitude);
  const radius = num(value.radius_m);
  return latitude === null || longitude === null || radius === null ? null : { ...site, latitude, longitude, radius };
}

function personFrom(value: unknown): Person | null {
  if (!isRecord(value)) return null;
  const name = text(value.name);
  return name ? { userId: whole(value.user_id), name } : null;
}

export function attendanceFrom(value: unknown): Attendance | null {
  if (!isRecord(value)) return null;
  const id = whole(value.id);
  const checkIn = stamp(value.check_in);
  if (id === null || !checkIn) return null;
  return {
    id,
    checkIn,
    checkOut: stamp(value.check_out),
    workedHours: num(value.worked_hours) ?? 0,
    lateMinutes: whole(value.late_minutes) ?? 0,
    inSite: siteFrom(value.in_site),
    inDistance: num(value.in_distance_m),
    outSite: siteFrom(value.out_site),
    outDistance: num(value.out_distance_m),
    fromCorrection: value.from_correction === true,
    review: typeof value.review === 'string' && reviews.has(value.review) ? (value.review as Review) : 'none',
  };
}

export function correctionFrom(value: unknown): Correction | null {
  if (!isRecord(value)) return null;
  const id = whole(value.id);
  const way = direction(value.direction);
  const requestedAt = stamp(value.requested_at);
  if (id === null || !way || !requestedAt || typeof value.state !== 'string' || !correctionStates.has(value.state)) return null;
  return {
    id,
    direction: way,
    requestedAt,
    reason: str(value.reason),
    state: value.state as CorrectionState,
    approvers: list(value.approvers).map(personFrom).filter((one): one is Person => one !== null),
    decidedBy: personFrom(value.decided_by),
    decidedAt: stamp(value.decided_at),
    refuseReason: text(value.refuse_reason),
    attendanceId: whole(value.attendance_id),
  };
}

function dayFrom(value: unknown): Day | null {
  if (!isRecord(value) || typeof value.date !== 'string' || !day.test(value.date)) return null;
  return typeof value.status === 'string' && statuses.has(value.status) ? { date: value.date, status: value.status as DayStatus } : null;
}

function shiftFrom(value: unknown): Shift | null {
  if (!isRecord(value)) return null;
  const start = text(value.start);
  const end = text(value.end);
  return start && end ? { name: str(value.name), start, end, tolerance: whole(value.tolerance_minutes) ?? 0 } : null;
}

function attendances(value: unknown): Attendance[] {
  return list(value).map(attendanceFrom).filter((one): one is Attendance => one !== null);
}

function corrections(value: unknown): Correction[] {
  return list(value).map(correctionFrom).filter((one): one is Correction => one !== null);
}

export function todayFrom(value: unknown, now = Date.now()): Today {
  const raw = isRecord(value) ? value : {};
  const serverTime = stamp(raw.server_time);
  const next = direction(raw.next);
  if (!serverTime || !next || typeof raw.date !== 'string' || !day.test(raw.date)) throw new Error('attendance_shape');
  return {
    serverTime,
    tz: str(raw.tz) || 'UTC',
    date: raw.date,
    employee: isRecord(raw.employee) ? str(raw.employee.name) : '',
    next,
    today: attendances(raw.today),
    shift: shiftFrom(raw.shift),
    week: list(raw.week).map(dayFrom).filter((one): one is Day => one !== null),
    sites: list(raw.sites).map(officeFrom).filter((one): one is Office => one !== null),
    corrections: corrections(raw.corrections),
    skewMs: utcMs(serverTime) - now,
  };
}

export function isCurrent(today: Today, now = Date.now()): boolean {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone: today.tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(now + today.skewMs)) === today.date;
  } catch {
    return false;
  }
}

export function locatedFrom(value: unknown): Located {
  const raw = isRecord(value) ? value : {};
  const way = direction(raw.direction);
  if (typeof raw.verdict !== 'string' || !verdicts.has(raw.verdict) || !way) throw new Error('locate_shape');
  const token = text(raw.check_token);
  return {
    verdict: raw.verdict as Verdict,
    direction: way,
    site: siteFrom(raw.site),
    distance: num(raw.distance_m) ?? 0,
    radius: num(raw.radius_m) ?? 0,
    accuracy: num(raw.accuracy_m) ?? 0,
    serverTime: stamp(raw.server_time) ?? '',
    token: raw.verdict === 'inside' ? token : null,
    expiresIn: whole(raw.expires_in) ?? 0,
  };
}

export function historyFrom(value: unknown): HistoryDay[] {
  const raw = isRecord(value) ? value : {};
  return list(raw.days).flatMap((one) => {
    const found = dayFrom(one);
    return found && isRecord(one) ? [{ ...found, attendances: attendances(one.attendances), corrections: corrections(one.corrections) }] : [];
  });
}

export async function readToday(account: Account): Promise<Today> {
  return todayFrom(await bearer<unknown>(account, '/kaitech_mobile/attendance'));
}

export async function locate(account: Account, position: Position): Promise<Located> {
  return locatedFrom(
    await bearer<unknown>(account, '/kaitech_mobile/attendance/locate', {
      method: 'POST',
      body: { latitude: position.latitude, longitude: position.longitude, accuracy: position.accuracy, mocked: position.mocked, fixed_at: position.fixedAt },
    }),
  );
}

export async function punch(account: Account, token: string, way: Direction, photo: FormFile): Promise<Punched> {
  const raw = await bearerForm<unknown>(account, '/kaitech_mobile/attendance/punch', { check_token: token, direction: way }, [{ field: 'photo', file: photo }]);
  const answer = isRecord(raw) ? raw : {};
  const attendance = attendanceFrom(answer.attendance);
  const next = direction(answer.next);
  if (!attendance || !next) throw new Error('punch_shape');
  return { attendance, next };
}

export async function askCorrection(account: Account, key: string, way: Direction, reason: string, position: Position | null): Promise<Correction> {
  const place = position ? { latitude: position.latitude, longitude: position.longitude, accuracy: position.accuracy, mocked: position.mocked } : {};
  const raw = await bearer<unknown>(account, '/kaitech_mobile/attendance/corrections', { method: 'POST', body: { key, direction: way, reason, ...place } });
  const found = correctionFrom(isRecord(raw) ? raw.correction : null);
  if (!found) throw new Error('correction_shape');
  return found;
}

export async function withdrawCorrection(account: Account, id: number): Promise<Correction> {
  const raw = await bearer<unknown>(account, `/kaitech_mobile/attendance/corrections/${id}/withdraw`, { method: 'POST', body: {} });
  const found = correctionFrom(isRecord(raw) ? raw.correction : null);
  if (!found) throw new Error('correction_shape');
  return found;
}

export function historyPath(from: string, to: string): string {
  return `attendance.history.${from}.${to}`;
}

export async function readHistory(account: Account, from: string, to: string): Promise<HistoryDay[]> {
  return historyFrom(await bearer<unknown>(account, '/kaitech_mobile/attendance/history', { query: { date_from: from, date_to: to } }));
}
