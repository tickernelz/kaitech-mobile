import { exitPoint, mapFrom, step, tileSize, zoneAt } from '../src/features/kaispace/room/model';
import { initialRoom, roomReducer, selfOf, type RoomEvent, type RoomView } from '../src/features/kaispace/room/state';

const floor = { type: 'floor' };
const wall = { type: 'wall' };
const tiles = Array.from({ length: 6 }, (_, y) => Array.from({ length: 8 }, (_, x) => (x === 4 && y < 5 ? wall : floor)));
const at = (tile: number) => tile * tileSize + tileSize / 2;
const player = (id: string, x: number, y: number, extra: object = {}) => ({ id, name: 'P ' + id, userId: 'u' + id, x, y, direction: 'down', color: '#225899', ...extra });
const roomState = (players: object[]) => ({
  id: 'r1',
  name: 'Main Office',
  tiles,
  players,
  furniture: [],
  zones: [{ id: 'z1', name: 'Huddle Room', label: 'HUDDLE', type: 'meeting', x: 0, y: 0, width: 3, height: 3 }],
  accessAreas: [{ id: 'a1', name: 'Lobby', x: 6, y: 0, width: 2, height: 2 }],
});

function run(events: RoomEvent[], from: RoomView = initialRoom): RoomView {
  return events.reduce(roomReducer, from);
}

const joinedAs = (selfId: string, players: object[]) => run([{ type: 'connected', selfId }, { type: 'state', payload: roomState(players) }]);

describe('Room state', () => {
  test('room:state lists everyone, reads the map and places me where the server put me', () => {
    const view = joinedAs('me', [player('me', at(1), at(1)), player('b', at(6), at(4), { handRaised: true, micMuted: false })]);
    expect(view.status).toBe('joined');
    expect(view.name).toBe('Main Office');
    expect(Object.keys(view.players).sort()).toEqual(['b', 'me']);
    expect(view.players.b).toMatchObject({ hand: true, micMuted: false, cameraOff: true });
    expect(view.correction).toMatchObject({ x: at(1), y: at(1), teleport: true });
    expect(view.map?.zones[0].name).toBe('HUDDLE');
    expect(view.map?.accessAreas[0].kind).toBe('access');
  });

  test('a stale move that arrives after a newer one is dropped, like the web client', () => {
    let view = joinedAs('me', [player('me', at(1), at(1)), player('b', at(6), at(4))]);
    view = run(
      [
        { type: 'moved', payload: { id: 'b', x: 210, y: 140, direction: 'left', seq: 5 } },
        { type: 'moved', payload: { id: 'b', x: 200, y: 140, direction: 'left', seq: 4 } },
        { type: 'moved', payload: { id: 'b', x: 205, y: 140, direction: 'left', seq: 5 } },
      ],
      view,
    );
    expect(view.players.b).toMatchObject({ x: 210, moving: true, direction: 'left' });
    view = run([{ type: 'moved', payload: { id: 'b', x: 190, y: 140, direction: 'left', seq: 6 } }], view);
    expect(view.players.b.x).toBe(190);
  });

  test('moves for someone who left, someone unknown, or before room:state change nothing', () => {
    const early = run([{ type: 'connected', selfId: 'me' }, { type: 'moved', payload: { id: 'b', x: 1, y: 1, seq: 1 } }, { type: 'joined', payload: player('c', 1, 1) }]);
    expect(early.players).toEqual({});
    let view = joinedAs('me', [player('me', at(1), at(1)), player('b', at(6), at(4))]);
    view = run([{ type: 'left', payload: 'b' }, { type: 'moved', payload: { id: 'b', x: 1, y: 1, seq: 9 } }, { type: 'stopped', payload: { id: 'b', x: 1, y: 1 } }, { type: 'hand', payload: { id: 'b', handRaised: true } }, { type: 'moved', payload: { id: 'ghost', x: 1, y: 1 } }], view);
    expect(Object.keys(view.players)).toEqual(['me']);
  });

  test('my own position only changes from the server when it stops or teleports me', () => {
    let view = joinedAs('me', [player('me', at(1), at(1))]);
    const first = view.correction?.n ?? 0;
    view = run([{ type: 'moved', payload: { id: 'me', x: 999, y: 999, seq: 1 } }], view);
    expect(view.correction?.n).toBe(first);
    view = run([{ type: 'stopped', payload: { id: 'me', direction: 'up' } }], view);
    expect(view.correction?.n).toBe(first);
    view = run([{ type: 'stopped', payload: { id: 'me', x: 80, y: 48, direction: 'up' } }], view);
    expect(view.correction).toMatchObject({ x: 80, y: 48, teleport: false, n: first + 1 });
    view = run([{ type: 'teleported', payload: { id: 'me', x: 16, y: 16, direction: 'down' } }], view);
    expect(view.correction).toMatchObject({ x: 16, y: 16, teleport: true, n: first + 2 });
    expect(selfOf(view)).toMatchObject({ x: 16, y: 16 });
  });

  test('a dropped connection keeps the room on screen and a reconnect starts clean on a new socket', () => {
    let view = joinedAs('me', [player('me', at(1), at(1)), player('b', at(6), at(4))]);
    view = run([{ type: 'moved', payload: { id: 'b', x: 200, y: 140, seq: 40 } }, { type: 'hold', payload: { held: true, pending: true } }, { type: 'meetingStarted', payload: { zoneId: 'z1', url: 'https://meet' } }, { type: 'zone', id: 'z1' }, { type: 'lost' }], view);
    expect(view.status).toBe('reconnecting');
    expect(view.players.b).toBeDefined();
    view = run([{ type: 'connected', selfId: 'me2' }], view);
    expect(view).toMatchObject({ status: 'reconnecting', selfId: 'me2', hold: { held: false, pending: false }, meetings: {}, here: null });
    view = run([{ type: 'state', payload: roomState([player('me2', at(2), at(2)), player('b2', at(6), at(4))]) }, { type: 'moved', payload: { id: 'b2', x: 190, y: 140, seq: 1 } }], view);
    expect(view.status).toBe('joined');
    expect(Object.keys(view.players).sort()).toEqual(['b2', 'me2']);
    expect(view.players.b2.x).toBe(190);
    expect(view.correction).toMatchObject({ x: at(2), y: at(2), teleport: true });
  });

  test('a refused join and a session taken elsewhere end the room and ignore anything after', () => {
    const denied = run([{ type: 'connected', selfId: 'me' }, { type: 'denied', payload: { roomSlug: 'x', reason: 'room-full' } }, { type: 'state', payload: roomState([player('me', 1, 1)]) }]);
    expect(denied).toMatchObject({ status: 'denied', reason: 'room-full', players: {} });
    const taken = run([{ type: 'takenOver', superseded: false }, { type: 'lost' }, { type: 'connected', selfId: 'other' }], joinedAs('me', [player('me', at(1), at(1))]));
    expect(taken.status).toBe('takenOver');
    expect(taken.selfId).toBe('me');
    expect(run([{ type: 'connecting' }], taken).status).toBe('connecting');
  });

  test('being removed by an admin or a finished queue slot ends the room and keeps who did it', () => {
    const view = run([{ type: 'removed', reason: 'kicked', by: 'Sari' }, { type: 'state', payload: roomState([player('me', 1, 1)]) }], joinedAs('me', [player('me', at(1), at(1))]));
    expect(view).toMatchObject({ status: 'removed', reason: 'kicked', by: 'Sari' });
    expect(run([{ type: 'connecting' }], view)).toMatchObject({ status: 'connecting', reason: null, by: '' });
  });

  test('a batch of moves applies in order, so a stale packet inside it is still dropped', () => {
    const view = run(
      [{ type: 'batch', events: [{ type: 'moved', payload: { id: 'b', x: 210, y: 140, seq: 5 } }, { type: 'moved', payload: { id: 'b', x: 200, y: 140, seq: 4 } }, { type: 'moved', payload: { id: 'b', x: 220, y: 140, seq: 6 } }] }],
      joinedAs('me', [player('me', at(1), at(1)), player('b', at(6), at(4))]),
    );
    expect(view.players.b.x).toBe(220);
    expect(view.seqs.b).toBe(6);
  });

  test('hand, mic and camera updates land on the right person', () => {
    let view = joinedAs('me', [player('me', at(1), at(1)), player('b', at(6), at(4))]);
    view = run([{ type: 'hand', payload: { id: 'b', handRaised: true } }, { type: 'mic', payload: { id: 'b', micMuted: false } }, { type: 'camera', payload: { id: 'b', cameraOff: false } }, { type: 'toggled', toggle: 'hand', value: true }], view);
    expect(view.players.b).toMatchObject({ hand: true, micMuted: false, cameraOff: false });
    expect(view.players.me.hand).toBe(true);
    view = run([{ type: 'recording', payload: { active: true, zoneId: 'z1' } }, { type: 'meetingStarted', payload: { zoneId: 'z1', url: 'u' } }, { type: 'meetingEnded', payload: { zoneId: 'z1' } }], view);
    expect(view.recording).toEqual({ active: true, zoneId: 'z1' });
    expect(view.meetings).toEqual({});
  });
});

describe('Room movement', () => {
  const map = mapFrom({ tiles: [...tiles, [null, floor]], impassableAreaRects: [{ x: at(2) - 4, y: at(4) - 4, w: 8, h: 8 }, { x: 0, y: 0, w: 999, h: 999, body: true }] })!;

  test('a wall stops the walk on that axis and the player slides along it', () => {
    const right = step(map.grid, at(3) + 10, at(1), 1, 0, 50);
    expect(right?.x).toBe(at(3) + 10);
    expect(right?.direction).toBe('right');
    const slide = step(map.grid, at(3) + 10, at(1), 1, 1, 100);
    expect(slide?.x).toBe(at(3) + 10);
    expect(slide?.y).toBeGreaterThan(at(1));
    expect(step(map.grid, at(1), at(1), 0.1, 0.1, 16)).toBeNull();
  });

  test('a walk speed matches the server and stops at the map edge, holes and impassable areas', () => {
    expect(step(map.grid, at(1), at(1), 0, 1, 500)?.y).toBeCloseTo(at(1) + 92);
    expect(step(map.grid, at(1), at(1), -1, 0, 5000)?.x).toBe(tileSize / 2);
    expect(step(map.grid, at(0), at(5), 0, 1, 100)?.y).toBe(at(5));
    expect(step(map.grid, at(2), at(3), 0, 1, 180)?.y).toBe(at(3));
  });

  test('a player the server placed inside a wall can still walk out', () => {
    expect(step(map.grid, at(4), at(1), -1, 0, 100)?.x).toBeLessThan(at(4));
  });

  test('the zone list drops zones drawn twice on the same spot and puts meeting rooms first', () => {
    const shown = mapFrom({
      tiles,
      zones: [
        { id: 'd2', name: 'Private', type: 'desk', x: 4, y: 4, width: 2, height: 2 },
        { id: 'r10', name: 'Room 10', type: 'record', x: 0, y: 3, width: 3, height: 3 },
        { id: 'r2', name: 'Room 2', type: 'record', x: 0, y: 0, width: 3, height: 3 },
        { id: 'p2', name: 'Private', type: 'desk', x: 0, y: 0, width: 3, height: 3 },
        { id: 'm', name: 'Huddle', type: 'meeting', x: 5, y: 0, width: 2, height: 2 },
      ],
    })!;
    expect(shown.shown.map((zone) => zone.id)).toEqual(['m', 'r2', 'r10', 'd2']);
    expect(shown.zones).toHaveLength(5);
  });

  test('leaving a zone picks the nearest free tile just outside it, never a wall or a tile inside', () => {
    const zone = { id: 'z', name: 'CEO', x: 1, y: 1, width: 2, height: 2, kind: 'general' as const };
    expect(exitPoint(map, zone, at(1), at(1))).toEqual({ x: at(1), y: at(0) });
    expect(exitPoint(map, zone, at(2), at(2))).toEqual({ x: at(3), y: at(2) });
    const boxed = mapFrom({ tiles: [[wall, wall, wall], [wall, floor, wall], [wall, wall, wall]] })!;
    expect(exitPoint(boxed, { ...zone, x: 1, y: 1, width: 1, height: 1 }, at(1), at(1))).toBeNull();
  });

  test('a tap finds the smallest zone under it', () => {
    const zones = [
      { id: 'big', name: 'Hall', x: 0, y: 0, width: 8, height: 6, kind: 'general' as const },
      { id: 'small', name: 'Desk', x: 1, y: 1, width: 2, height: 2, kind: 'desk' as const },
    ];
    expect(zoneAt(zones, at(1), at(1))?.id).toBe('small');
    expect(zoneAt(zones, at(6), at(4))?.id).toBe('big');
    expect(zoneAt(zones, at(9), at(9))).toBeNull();
  });
});
