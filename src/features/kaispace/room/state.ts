import { directionOf, finite, mapFrom, playerFrom, record, type Direction, type Player, type RoomMap } from './model';

export type Status = 'connecting' | 'joined' | 'reconnecting' | 'denied' | 'takenOver' | 'removed' | 'failed';
export type Removal = 'kicked' | 'queue' | 'revoked';
export type Correction = { x: number; y: number; direction: Direction; teleport: boolean; n: number };
export type RoomView = {
  status: Status;
  reason: string | null;
  by: string;
  selfId: string | null;
  name: string;
  map: RoomMap | null;
  players: Record<string, Player>;
  seqs: Record<string, number>;
  correction: Correction | null;
  hold: { held: boolean; pending: boolean };
  recording: { active: boolean; zoneId: string | null };
  meetings: Record<string, string>;
  here: string | null;
};
export type Toggle = 'hand' | 'micMuted' | 'cameraOff';
export type RoomEvent =
  | { type: 'connecting' }
  | { type: 'connected'; selfId: string }
  | { type: 'lost' }
  | { type: 'takenOver'; superseded: boolean }
  | { type: 'removed'; reason: Removal; by: string }
  | { type: 'batch'; events: RoomEvent[] }
  | { type: 'failed'; reason: string }
  | { type: 'walked'; x: number; y: number; direction: Direction }
  | { type: 'toggled'; toggle: Toggle; value: boolean }
  | { type: 'zone'; id: string | null }
  | {
      type: 'state' | 'joined' | 'left' | 'moved' | 'stopped' | 'teleported' | 'hand' | 'mic' | 'camera' | 'hold' | 'recording' | 'meetingStarted' | 'meetingEnded' | 'denied';
      payload: unknown;
    };

export const initialRoom: RoomView = {
  status: 'connecting',
  reason: null,
  by: '',
  selfId: null,
  name: '',
  map: null,
  players: {},
  seqs: {},
  correction: null,
  hold: { held: false, pending: false },
  recording: { active: false, zoneId: null },
  meetings: {},
  here: null,
};

export const endedStatuses = new Set<Status>(['denied', 'takenOver', 'removed', 'failed']);

function idOf(payload: unknown): string {
  const raw = record(payload);
  return typeof raw?.id === 'string' ? raw.id : '';
}

function patch(view: RoomView, id: string, change: Partial<Player>): RoomView {
  const player = view.players[id];
  return player ? { ...view, players: { ...view.players, [id]: { ...player, ...change } } } : view;
}

function corrected(view: RoomView, x: number, y: number, direction: Direction, teleport: boolean): RoomView {
  return { ...view, correction: { x, y, direction, teleport, n: (view.correction?.n ?? 0) + 1 } };
}

function flag(payload: unknown, key: string): boolean {
  return record(payload)?.[key] === true;
}

function joined(view: RoomView, payload: unknown): RoomView {
  const raw = record(payload);
  const players: Record<string, Player> = {};
  for (const item of Array.isArray(raw?.players) ? raw.players : []) {
    const player = playerFrom(item);
    if (player) players[player.id] = player;
  }
  const next: RoomView = {
    ...view,
    status: 'joined',
    reason: null,
    name: typeof raw?.name === 'string' ? raw.name : view.name,
    map: mapFrom(raw) ?? view.map,
    players,
    seqs: {},
  };
  const self = view.selfId ? players[view.selfId] : undefined;
  return self ? corrected(next, self.x, self.y, self.direction, true) : next;
}

function moved(view: RoomView, payload: unknown): RoomView {
  const raw = record(payload);
  const id = idOf(payload);
  const x = finite(raw?.x);
  const y = finite(raw?.y);
  if (!view.players[id] || id === view.selfId || x === null || y === null) return view;
  const seq = typeof raw?.seq === 'number' && Number.isSafeInteger(raw.seq) ? raw.seq : null;
  const last = view.seqs[id];
  if (seq !== null && last !== undefined && seq <= last) return view;
  const next = patch(view, id, { x, y, direction: directionOf(raw?.direction), moving: true });
  return seq === null ? next : { ...next, seqs: { ...next.seqs, [id]: seq } };
}

function placed(view: RoomView, payload: unknown, teleport: boolean): RoomView {
  const raw = record(payload);
  const id = idOf(payload);
  if (!view.players[id]) return view;
  const x = finite(raw?.x);
  const y = finite(raw?.y);
  const direction = directionOf(raw?.direction);
  const position = x !== null && y !== null ? { x, y } : {};
  const next = patch(view, id, { ...position, direction, moving: false });
  return id === view.selfId && x !== null && y !== null ? corrected(next, x, y, direction, teleport) : next;
}

function socketEvent(view: RoomView, event: Extract<RoomEvent, { payload: unknown }>): RoomView {
  const raw = record(event.payload);
  switch (event.type) {
    case 'state':
      return joined(view, event.payload);
    case 'denied':
      return { ...view, status: 'denied', reason: typeof raw?.reason === 'string' && raw.reason ? raw.reason : 'error' };
    case 'hold':
      return { ...view, hold: { held: raw?.held === true, pending: raw?.pending === true } };
    case 'recording':
      return { ...view, recording: { active: raw?.active === true, zoneId: raw?.active === true && typeof raw.zoneId === 'string' ? raw.zoneId : null } };
    case 'meetingStarted':
      return typeof raw?.zoneId === 'string' ? { ...view, meetings: { ...view.meetings, [raw.zoneId]: typeof raw.url === 'string' ? raw.url : '' } } : view;
    case 'meetingEnded': {
      if (typeof raw?.zoneId !== 'string') return view;
      const meetings = { ...view.meetings };
      delete meetings[raw.zoneId];
      return { ...view, meetings };
    }
    default:
      break;
  }
  if (view.status !== 'joined') return view;
  switch (event.type) {
    case 'joined': {
      const player = playerFrom(event.payload);
      if (!player) return view;
      const seqs = { ...view.seqs };
      delete seqs[player.id];
      return { ...view, players: { ...view.players, [player.id]: player }, seqs };
    }
    case 'left': {
      const id = typeof event.payload === 'string' ? event.payload : idOf(event.payload);
      if (!view.players[id] || id === view.selfId) return view;
      const players = { ...view.players };
      const seqs = { ...view.seqs };
      delete players[id];
      delete seqs[id];
      return { ...view, players, seqs };
    }
    case 'moved':
      return moved(view, event.payload);
    case 'stopped':
      return placed(view, event.payload, false);
    case 'teleported':
      return placed(view, event.payload, true);
    case 'hand':
      return patch(view, idOf(event.payload), { hand: flag(event.payload, 'handRaised') });
    case 'mic':
      return patch(view, idOf(event.payload), { micMuted: flag(event.payload, 'micMuted') });
    case 'camera':
      return patch(view, idOf(event.payload), { cameraOff: flag(event.payload, 'cameraOff') });
    default:
      return view;
  }
}

export function roomReducer(view: RoomView, event: RoomEvent): RoomView {
  if (event.type === 'connecting') return { ...initialRoom, correction: view.correction };
  if (event.type === 'batch') return event.events.reduce(roomReducer, view);
  if (endedStatuses.has(view.status)) return view;
  switch (event.type) {
    case 'connected':
      return {
        ...view,
        selfId: event.selfId,
        status: view.status === 'connecting' ? 'connecting' : 'reconnecting',
        hold: initialRoom.hold,
        recording: initialRoom.recording,
        meetings: {},
        here: null,
      };
    case 'lost':
      return view.status === 'joined' ? { ...view, status: 'reconnecting' } : view;
    case 'takenOver':
      return { ...view, status: 'takenOver', reason: null };
    case 'removed':
      return { ...view, status: 'removed', reason: event.reason, by: event.by };
    case 'failed':
      return { ...view, status: 'failed', reason: event.reason };
    case 'walked':
      return view.selfId ? patch(view, view.selfId, { x: event.x, y: event.y, direction: event.direction, moving: false }) : view;
    case 'zone':
      return { ...view, here: event.id };
    case 'toggled': {
      return view.selfId ? patch(view, view.selfId, { [event.toggle]: event.value }) : view;
    }
    default:
      return socketEvent(view, event);
  }
}

export function selfOf(view: RoomView): Player | null {
  return view.selfId ? (view.players[view.selfId] ?? null) : null;
}
