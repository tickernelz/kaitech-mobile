import { io, type ManagerOptions, type Socket, type SocketOptions } from 'socket.io-client';
import { record, type Direction } from './model';
import type { RoomEvent } from './state';

export type Join = { baseUrl: string; token: string; slug: string; name: string; userId: string; avatar: Record<string, unknown> };
export type Ack = { ok: boolean; reason: string | null };
export type RoomNotice =
  | { kind: 'hand'; name: string }
  | { kind: 'release'; allowed: boolean; by: string }
  | { kind: 'zoneDenied'; reason: string }
  | { kind: 'zoneEnded'; zoneId: string; name: string; nudge: boolean }
  | { kind: 'pulled'; by: string }
  | { kind: 'muted'; by: string };
export type Connect = (url: string, options: Partial<ManagerOptions & SocketOptions>) => Socket;

export const joinTimeoutMs = 25_000;
export const teleportTimeoutMs = 3_000;
export const releaseTimeoutMs = 5_000;
export const superseded = 'SESSION_SUPERSEDED';
export const invalidToken = 'INVALID_TOKEN';
export const guestRevoked = 'GUEST_LINK_REVOKED';

const forwarded: [string, Extract<RoomEvent, { payload: unknown }>['type']][] = [
  ['room:state', 'state'],
  ['room:join_denied', 'denied'],
  ['player:joined', 'joined'],
  ['player:left', 'left'],
  ['player:moved', 'moved'],
  ['player:stopped', 'stopped'],
  ['player:teleported', 'teleported'],
  ['player:hand_updated', 'hand'],
  ['player:mic_updated', 'mic'],
  ['player:camera_updated', 'camera'],
  ['access:hold_state', 'hold'],
  ['recording:active_changed', 'recording'],
  ['meeting:started', 'meetingStarted'],
  ['meeting:ended', 'meetingEnded'],
];

function name(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

export class RoomConnection {
  private socket: Socket | null = null;
  private seq = 0;
  private finished = false;
  private joinTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(
    private readonly join: Join,
    private readonly dispatch: (event: RoomEvent) => void,
    private readonly notify: (notice: RoomNotice) => void,
    private readonly connect: Connect = io,
  ) {}

  start(): void {
    const socket = this.connect(this.join.baseUrl, {
      transports: ['websocket'],
      forceNew: true,
      autoConnect: false,
      reconnection: true,
      reconnectionDelay: 1_000,
      reconnectionDelayMax: 5_000,
      auth: { token: this.join.token },
    });
    this.socket = socket;
    socket.on('connect', () => {
      if (this.finished) return;
      this.dispatch({ type: 'connected', selfId: socket.id ?? '' });
      socket.emit('room:join', this.join.slug, this.join.name, this.join.avatar, this.join.userId);
      this.armJoinTimer();
    });
    socket.on('disconnect', (reason: string) => {
      if (this.finished) return;
      this.clearJoinTimer();
      this.dispatch({ type: 'lost' });
      if (reason === 'io server disconnect') socket.connect();
    });
    socket.on('connect_error', (error: Error) => {
      if (this.finished) return;
      if (socket.active) {
        this.dispatch({ type: 'lost' });
        return;
      }
      this.end(error.message === superseded ? { type: 'takenOver', superseded: true } : { type: 'failed', reason: error.message === invalidToken ? 'invalid_token' : 'refused' });
    });
    socket.on('session:taken_over', () => this.end({ type: 'takenOver', superseded: false }));
    socket.on(superseded, () => this.end({ type: 'takenOver', superseded: true }));
    socket.on('player:kicked', (payload: unknown) => this.end({ type: 'removed', reason: 'kicked', by: name(record(payload)?.byName) }));
    socket.on('queue:session_ended', (payload: unknown) => this.end({ type: 'removed', reason: 'queue', by: name(record(payload)?.roomName) }));
    socket.on(guestRevoked, () => this.end({ type: 'removed', reason: 'revoked', by: '' }));
    socket.on('zone:session_ended', (payload: unknown) => {
      const raw = record(payload);
      if (!this.finished && typeof raw?.zoneId === 'string') this.notify({ kind: 'zoneEnded', zoneId: raw.zoneId, name: name(raw.zoneName), nudge: raw.nudgeOut !== false });
    });
    socket.on('force_pull:pulled', (payload: unknown) => {
      if (!this.finished) this.notify({ kind: 'pulled', by: name(record(payload)?.byName) });
    });
    socket.on('player:force_muted', (payload: unknown) => {
      if (!this.finished) this.notify({ kind: 'muted', by: name(record(payload)?.byName) });
    });
    for (const [wire, type] of forwarded) {
      socket.on(wire, (payload: unknown) => {
        if (this.finished) return;
        if (type === 'state') this.clearJoinTimer();
        this.dispatch({ type, payload });
        if (type === 'denied') this.end(null);
      });
    }
    socket.on('player:hand_alert', (payload: unknown) => {
      if (!this.finished) this.notify({ kind: 'hand', name: name(record(payload)?.fromName) });
    });
    socket.on('access:release_decided', (payload: unknown) => {
      const raw = record(payload);
      if (!this.finished) this.notify({ kind: 'release', allowed: raw?.allowed === true, by: name(raw?.byName) });
    });
    socket.on('zone:locked_denied', (payload: unknown) => {
      if (!this.finished) this.notify({ kind: 'zoneDenied', reason: name(record(payload)?.reason) || 'locked' });
    });
    socket.connect();
  }

  private live(): Socket | null {
    return !this.finished && this.socket?.connected ? this.socket : null;
  }

  private armJoinTimer(): void {
    this.clearJoinTimer();
    this.joinTimer = setTimeout(() => this.end({ type: 'failed', reason: 'timeout' }), joinTimeoutMs);
  }

  private clearJoinTimer(): void {
    if (this.joinTimer) clearTimeout(this.joinTimer);
    this.joinTimer = null;
  }

  private end(event: RoomEvent | null): void {
    if (this.finished) return;
    this.finished = true;
    this.clearJoinTimer();
    if (event) this.dispatch(event);
    const socket = this.socket;
    if (!socket) return;
    socket.io.reconnection(false);
    socket.removeAllListeners();
    socket.disconnect();
  }

  close(): void {
    if (!this.finished && this.socket?.connected) this.socket.emit('room:leave');
    this.end(null);
  }

  move(x: number, y: number, direction: Direction): void {
    this.seq += 1;
    this.live()?.volatile.emit('player:move', { x, y, direction, isRunning: false, seq: this.seq });
  }

  stop(x: number, y: number, direction: Direction): void {
    this.live()?.emit('player:stop', { x, y, direction });
  }

  teleportTo(x: number, y: number, direction: Direction): void {
    this.live()?.emit('player:teleport_to', { x, y, direction });
  }

  private ask(event: string, payload: unknown, timeout: number): Promise<Ack> {
    const socket = this.live();
    if (!socket) return Promise.resolve({ ok: false, reason: 'not_connected' });
    return new Promise((resolve) => {
      socket.timeout(timeout).emit(event, payload, (error: unknown, answer: unknown) => {
        const raw = record(answer);
        if (error) resolve({ ok: false, reason: 'timeout' });
        else resolve({ ok: raw?.ok === true, reason: raw?.ok === true ? null : name(raw?.reason) || 'error' });
      });
    });
  }

  teleportToZone(zoneId: string, direction: Direction): Promise<Ack> {
    return this.ask('player:teleport_to_zone', { zoneId, direction }, teleportTimeoutMs);
  }

  requestRelease(): Promise<Ack> {
    return this.ask('access:release_request', {}, releaseTimeoutMs);
  }

  cancelRelease(): void {
    this.live()?.emit('access:release_cancel');
  }

  hand(raised: boolean): void {
    this.live()?.emit('player:hand', raised);
  }

  mic(muted: boolean): void {
    this.live()?.emit('player:mic', muted);
  }

  camera(off: boolean): void {
    this.live()?.emit('player:camera', off);
  }

  zoneEnter(zoneId: string): void {
    this.live()?.emit('zone:enter', zoneId);
  }

  zoneExit(zoneId: string): void {
    this.live()?.emit('zone:exit', zoneId);
  }
}
