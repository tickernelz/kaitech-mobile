import type { Socket } from 'socket.io-client';
import { joinTimeoutMs, RoomConnection, teleportTimeoutMs, type Join } from '../src/features/kaispace/room/connection';
import type { RoomEvent } from '../src/features/kaispace/room/state';

type Handler = (...args: unknown[]) => void;
type Ask = { event: string; payload: unknown; reply: (error: unknown, answer?: unknown) => void; timeout: number };

function fakeSocket() {
  const handlers = new Map<string, Handler[]>();
  const sent: unknown[][] = [];
  const asks: Ask[] = [];
  const socket = {
    id: 'sock-1',
    connected: false,
    active: true,
    io: { reconnection: jest.fn() },
    on: (event: string, handler: Handler) => void handlers.set(event, [...(handlers.get(event) ?? []), handler]),
    emit: (...args: unknown[]) => void sent.push(args),
    volatile: { emit: (...args: unknown[]) => void sent.push(['volatile', ...args]) },
    timeout: (timeout: number) => ({ emit: (event: string, payload: unknown, reply: Ask['reply']) => void asks.push({ event, payload, reply, timeout }) }),
    connect: jest.fn(),
    disconnect: jest.fn(() => {
      socket.connected = false;
    }),
    removeAllListeners: jest.fn(() => handlers.clear()),
    fire: (event: string, ...args: unknown[]) => (handlers.get(event) ?? []).forEach((handler) => handler(...args)),
    up(id = 'sock-1') {
      socket.id = id;
      socket.connected = true;
      socket.fire('connect');
    },
  };
  return { socket, sent, asks };
}

const join: Join = { baseUrl: 'https://kaispace.test', token: 'tok', slug: 'main-office', name: 'Ana', userId: 'u1', avatar: { bodyShape: 'circle' } };

const opened: RoomConnection[] = [];

function open() {
  const fake = fakeSocket();
  const events: RoomEvent[] = [];
  const notices: unknown[] = [];
  const connect = jest.fn(() => fake.socket as unknown as Socket);
  const connection = new RoomConnection(join, (event) => events.push(event), (notice) => notices.push(notice), connect);
  connection.start();
  opened.push(connection);
  return { ...fake, events, notices, connect, connection };
}

afterEach(() => {
  opened.splice(0).forEach((connection) => connection.close());
  jest.useRealTimers();
});

describe('Room connection', () => {
  test('opens its own websocket for this room session and joins once connected', () => {
    const { connect, socket, sent, events } = open();
    expect(connect).toHaveBeenCalledWith('https://kaispace.test', expect.objectContaining({ forceNew: true, transports: ['websocket'], autoConnect: false, auth: { token: 'tok' } }));
    expect(socket.connect).toHaveBeenCalledTimes(1);
    socket.up();
    expect(events).toEqual([{ type: 'connected', selfId: 'sock-1' }]);
    expect(sent).toEqual([['room:join', 'main-office', 'Ana', { bodyShape: 'circle' }, 'u1']]);
  });

  test('every room event the screen needs reaches the reducer', () => {
    const { socket, events } = open();
    socket.up();
    for (const wire of ['room:state', 'player:joined', 'player:left', 'player:moved', 'player:stopped', 'player:teleported', 'player:hand_updated', 'player:mic_updated', 'player:camera_updated', 'access:hold_state', 'recording:active_changed', 'meeting:started', 'meeting:ended']) socket.fire(wire, { wire });
    expect(events.slice(1).map((event) => event.type)).toEqual(['state', 'joined', 'left', 'moved', 'stopped', 'teleported', 'hand', 'mic', 'camera', 'hold', 'recording', 'meetingStarted', 'meetingEnded']);
  });

  test('a dropped connection reconnects and joins the room again on the new socket', () => {
    const { socket, sent, events } = open();
    socket.up();
    socket.fire('room:state', {});
    socket.connected = false;
    socket.fire('disconnect', 'transport close');
    socket.fire('connect_error', new Error('websocket error'));
    expect(socket.connect).toHaveBeenCalledTimes(1);
    socket.up('sock-2');
    expect(events.map((event) => event.type)).toEqual(['connected', 'state', 'lost', 'lost', 'connected']);
    expect(sent.filter((args) => args[0] === 'room:join')).toHaveLength(2);
    expect(socket.io.reconnection).not.toHaveBeenCalled();
  });

  test('a server restart that closes the socket is reconnected by the app', () => {
    const { socket } = open();
    socket.up();
    socket.fire('disconnect', 'io server disconnect');
    expect(socket.connect).toHaveBeenCalledTimes(2);
  });

  test('another device taking the session ends the room for good without reconnecting', () => {
    const { socket, events } = open();
    socket.up();
    socket.fire('session:taken_over');
    expect(events.at(-1)).toEqual({ type: 'takenOver', superseded: false });
    expect(socket.io.reconnection).toHaveBeenCalledWith(false);
    expect(socket.disconnect).toHaveBeenCalled();
    socket.fire('room:state', {});
    expect(events.at(-1)?.type).toBe('takenOver');
  });

  test('a handshake refused because the account signed in elsewhere is a takeover, a bad token a failure', () => {
    const superseded = open();
    superseded.socket.active = false;
    superseded.socket.fire('connect_error', new Error('SESSION_SUPERSEDED'));
    expect(superseded.events).toEqual([{ type: 'takenOver', superseded: true }]);
    const invalid = open();
    invalid.socket.active = false;
    invalid.socket.fire('connect_error', new Error('INVALID_TOKEN'));
    expect(invalid.events).toEqual([{ type: 'failed', reason: 'invalid_token' }]);
  });

  test('a refused join stops the socket so it does not keep asking', () => {
    const { socket, events } = open();
    socket.up();
    socket.fire('room:join_denied', { roomSlug: 'main-office', reason: 'room-full' });
    expect(events.at(-1)).toEqual({ type: 'denied', payload: { roomSlug: 'main-office', reason: 'room-full' } });
    expect(socket.io.reconnection).toHaveBeenCalledWith(false);
    expect(socket.disconnect).toHaveBeenCalled();
  });

  test('a join the server never answers fails after the timeout', () => {
    jest.useFakeTimers();
    const { socket, events } = open();
    socket.up();
    jest.advanceTimersByTime(joinTimeoutMs);
    expect(events.at(-1)).toEqual({ type: 'failed', reason: 'timeout' });
  });

  test('moves carry a rising sequence and nothing is sent while disconnected', () => {
    const { socket, sent, connection } = open();
    connection.move(10, 10, 'up');
    expect(sent).toEqual([]);
    socket.up();
    connection.move(20, 10, 'right');
    connection.move(30, 10, 'right');
    connection.stop(30, 10, 'right');
    expect(sent.slice(1)).toEqual([
      ['volatile', 'player:move', { x: 20, y: 10, direction: 'right', isRunning: false, seq: 2 }],
      ['volatile', 'player:move', { x: 30, y: 10, direction: 'right', isRunning: false, seq: 3 }],
      ['player:stop', { x: 30, y: 10, direction: 'right' }],
    ]);
  });

  test('teleport to a zone resolves with the server answer, or a timeout when none comes', async () => {
    const { socket, asks, connection } = open();
    socket.up();
    const ok = connection.teleportToZone('z1', 'down');
    const refused = connection.teleportToZone('z2', 'down');
    const silent = connection.teleportToZone('z3', 'down');
    expect(asks.map((ask) => [ask.event, ask.payload, ask.timeout])).toEqual([
      ['player:teleport_to_zone', { zoneId: 'z1', direction: 'down' }, teleportTimeoutMs],
      ['player:teleport_to_zone', { zoneId: 'z2', direction: 'down' }, teleportTimeoutMs],
      ['player:teleport_to_zone', { zoneId: 'z3', direction: 'down' }, teleportTimeoutMs],
    ]);
    asks[0].reply(null, { ok: true });
    asks[1].reply(null, { ok: false, reason: 'blocked' });
    asks[2].reply(new Error('operation has timed out'));
    await expect(ok).resolves.toEqual({ ok: true, reason: null });
    await expect(refused).resolves.toEqual({ ok: false, reason: 'blocked' });
    await expect(silent).resolves.toEqual({ ok: false, reason: 'timeout' });
  });

  test.each([
    ['player:kicked', { byName: 'Sari' }, { type: 'removed', reason: 'kicked', by: 'Sari' }],
    ['queue:session_ended', { roomSlug: 'ceo', roomName: 'CEO Room' }, { type: 'removed', reason: 'queue', by: 'CEO Room' }],
    ['GUEST_LINK_REVOKED', { message: 'x' }, { type: 'removed', reason: 'revoked', by: '' }],
    ['SESSION_SUPERSEDED', { message: 'x' }, { type: 'takenOver', superseded: true }],
  ])('%s from the server ends the room for good and stops the socket', (wire, payload, ending) => {
    const { socket, events } = open();
    socket.up();
    socket.fire('room:state', {});
    socket.fire(wire, payload);
    expect(events.at(-1)).toEqual(ending);
    expect(socket.io.reconnection).toHaveBeenCalledWith(false);
    expect(socket.disconnect).toHaveBeenCalled();
    socket.fire('disconnect', 'io server disconnect');
    expect(socket.connect).toHaveBeenCalledTimes(1);
    expect(events.at(-1)).toEqual(ending);
  });

  test('hand alerts, release decisions and locked zones become notices', () => {
    const { socket, notices } = open();
    socket.up();
    socket.fire('player:hand_alert', { fromId: 'b', fromName: 'Budi' });
    socket.fire('access:release_decided', { allowed: true, byName: 'Sari' });
    socket.fire('zone:locked_denied', { zoneId: 'z1', reason: 'zone_full' });
    socket.fire('zone:session_ended', { roomSlug: 'r', zoneId: 'z9', zoneName: 'CEO Office', nudgeOut: true });
    socket.fire('zone:session_ended', { roomSlug: 'r', zoneId: 'z8', zoneName: 'Booth', nudgeOut: false });
    socket.fire('force_pull:pulled', { byName: 'Sari' });
    socket.fire('player:force_muted', { byName: 'Sari' });
    expect(notices).toEqual([
      { kind: 'hand', name: 'Budi' },
      { kind: 'release', allowed: true, by: 'Sari' },
      { kind: 'zoneDenied', reason: 'zone_full' },
      { kind: 'zoneEnded', zoneId: 'z9', name: 'CEO Office', nudge: true },
      { kind: 'zoneEnded', zoneId: 'z8', name: 'Booth', nudge: false },
      { kind: 'pulled', by: 'Sari' },
      { kind: 'muted', by: 'Sari' },
    ]);
  });

  test('leaving tells the server before closing the socket', () => {
    const { socket, sent, connection } = open();
    socket.up();
    connection.close();
    expect(sent.at(-1)).toEqual(['room:leave']);
    expect(socket.disconnect).toHaveBeenCalled();
    connection.hand(true);
    expect(sent.at(-1)).toEqual(['room:leave']);
  });
});
