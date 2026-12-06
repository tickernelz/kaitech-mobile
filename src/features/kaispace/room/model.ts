export const tileSize = 32;
export const playerSpeed = 184;
export const moveIntervalMs = 50;
export const deadZone = 0.2;

export type Direction = 'up' | 'down' | 'left' | 'right';
export type TileKind = 'floor' | 'wall' | 'door' | 'desk' | 'chair' | 'portal' | 'spawn' | 'blocked' | 'void';
export type ZoneKind = 'meeting' | 'desk' | 'focus' | 'general' | 'record' | 'access';
export type Rect = { x: number; y: number; w: number; h: number };
export type Zone = { id: string; name: string; x: number; y: number; width: number; height: number; kind: ZoneKind };
export type Player = {
  id: string;
  name: string;
  userId: string;
  x: number;
  y: number;
  direction: Direction;
  moving: boolean;
  color: string;
  hand: boolean;
  micMuted: boolean;
  cameraOff: boolean;
};
export type Grid = { width: number; height: number; blocked: number[]; rects: number[] };
export type RoomMap = {
  width: number;
  height: number;
  tiles: TileKind[];
  zones: Zone[];
  shown: Zone[];
  accessAreas: Zone[];
  furniture: Rect[];
  grid: Grid;
};

type Raw = Record<string, unknown>;

const tileKinds = new Set<string>(['floor', 'wall', 'door', 'desk', 'chair', 'portal', 'spawn', 'blocked']);
const blockedKinds = new Set<TileKind>(['wall', 'desk', 'chair', 'blocked', 'void']);
const zoneKinds = new Set<string>(['meeting', 'desk', 'focus', 'general', 'record']);
const directions = new Set<string>(['up', 'down', 'left', 'right']);

export function record(value: unknown): Raw | null {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Raw) : null;
}

export function finite(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function int(value: unknown): number | null {
  const number = finite(value);
  return number === null ? null : Math.floor(number);
}

function text(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

export function directionOf(value: unknown): Direction {
  return typeof value === 'string' && directions.has(value) ? (value as Direction) : 'down';
}

export function zoneFrom(value: unknown, kind?: ZoneKind): Zone | null {
  const raw = record(value);
  if (!raw || typeof raw.id !== 'string' || !raw.id) return null;
  const x = int(raw.x);
  const y = int(raw.y);
  const width = int(raw.width);
  const height = int(raw.height);
  if (x === null || y === null || width === null || height === null || width <= 0 || height <= 0) return null;
  const label = text(raw.label).trim();
  const type = text(raw.type);
  return { id: raw.id, name: label || text(raw.name).trim(), x, y, width, height, kind: kind ?? (zoneKinds.has(type) ? (type as ZoneKind) : 'general') };
}

export function playerFrom(value: unknown): Player | null {
  const raw = record(value);
  if (!raw || typeof raw.id !== 'string' || !raw.id) return null;
  const x = finite(raw.x);
  const y = finite(raw.y);
  if (x === null || y === null) return null;
  return {
    id: raw.id,
    name: text(raw.name).trim() || '?',
    userId: text(raw.userId),
    x,
    y,
    direction: directionOf(raw.direction),
    moving: raw.isMoving === true,
    color: /^#[0-9a-f]{6}$/i.test(text(raw.color)) ? text(raw.color) : '',
    hand: raw.handRaised === true,
    micMuted: raw.micMuted !== false,
    cameraOff: raw.cameraOff !== false,
  };
}

function rectFrom(value: unknown): Rect | null {
  const raw = record(value);
  if (!raw || raw.body === true) return null;
  const x = finite(raw.x);
  const y = finite(raw.y);
  const w = finite(raw.w);
  const h = finite(raw.h);
  return x === null || y === null || w === null || h === null || w <= 0 || h <= 0 ? null : { x, y, w, h };
}

function list(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

const kindOrder: ZoneKind[] = ['meeting', 'record', 'focus', 'general', 'desk', 'access'];
const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

export function shownZones(zones: Zone[]): Zone[] {
  const seen = new Set<string>();
  const kept = zones.filter((zone) => {
    const key = `${zone.x}.${zone.y}.${zone.width}.${zone.height}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  return kept.sort((a, b) => kindOrder.indexOf(a.kind) - kindOrder.indexOf(b.kind) || collator.compare(a.name, b.name));
}

export function mapFrom(value: unknown): RoomMap | null {
  const raw = record(value);
  const rows = list(raw?.tiles);
  if (!raw || rows.length === 0) return null;
  const height = rows.length;
  const width = rows.reduce<number>((widest, row) => Math.max(widest, list(row).length), 0);
  if (width === 0) return null;
  const tiles: TileKind[] = [];
  for (const row of rows) {
    const cells = list(row);
    for (let x = 0; x < width; x++) {
      const kind = text(record(cells[x])?.type);
      tiles.push(cells[x] == null ? 'void' : tileKinds.has(kind) ? (kind as TileKind) : 'floor');
    }
  }
  const furniture = list(raw.furniture).flatMap((item) => {
    const piece = record(item);
    const x = int(piece?.x);
    const y = int(piece?.y);
    if (x === null || y === null) return [];
    return [{ x, y, w: Math.max(1, int(piece?.tilesW) ?? 1), h: Math.max(1, int(piece?.tilesH) ?? 1) }];
  });
  const zones = list(raw.zones).map((zone) => zoneFrom(zone)).filter((zone): zone is Zone => zone !== null);
  const rects = [...list(raw.impassableAreaRects), ...list(raw.wallAreaRects)].map(rectFrom).filter((rect): rect is Rect => rect !== null);
  return {
    width,
    height,
    tiles,
    zones,
    shown: shownZones(zones),
    accessAreas: list(raw.accessAreas).map((zone) => zoneFrom(zone, 'access')).filter((zone): zone is Zone => zone !== null),
    furniture,
    grid: {
      width,
      height,
      blocked: tiles.map((kind) => (blockedKinds.has(kind) ? 1 : 0)),
      rects: rects.flatMap((rect) => [rect.x, rect.y, rect.w, rect.h]),
    },
  };
}

export function blockedAt(grid: Grid, px: number, py: number): boolean {
  'worklet';
  const tx = Math.floor(px / tileSize);
  const ty = Math.floor(py / tileSize);
  if (tx < 0 || ty < 0 || tx >= grid.width || ty >= grid.height) return true;
  if (grid.blocked[ty * grid.width + tx] === 1) return true;
  for (let index = 0; index + 3 < grid.rects.length; index += 4) {
    const x = grid.rects[index];
    const y = grid.rects[index + 1];
    if (px >= x && px < x + grid.rects[index + 2] && py >= y && py < y + grid.rects[index + 3]) return true;
  }
  return false;
}

export function clampToMap(value: number, tiles: number): number {
  'worklet';
  const half = tileSize / 2;
  return Math.max(half, Math.min(tiles * tileSize - half, value));
}

export type Step = { x: number; y: number; direction: Direction };

export function step(grid: Grid, x: number, y: number, dx: number, dy: number, ms: number): Step | null {
  'worklet';
  const length = Math.hypot(dx, dy);
  if (length < deadZone) return null;
  const distance = (playerSpeed * Math.min(1, length) * ms) / 1000;
  const vx = (dx / length) * distance;
  const vy = (dy / length) * distance;
  const direction: Direction = Math.abs(dx) >= Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up';
  const stuck = blockedAt(grid, x, y);
  let nextX = clampToMap(x + vx, grid.width);
  if (!stuck && blockedAt(grid, nextX, y)) nextX = x;
  let nextY = clampToMap(y + vy, grid.height);
  if (!stuck && blockedAt(grid, nextX, nextY)) nextY = y;
  return { x: nextX, y: nextY, direction };
}

export function zoneAt(zones: Zone[], px: number, py: number): Zone | null {
  const tx = Math.floor(px / tileSize);
  const ty = Math.floor(py / tileSize);
  let best: Zone | null = null;
  for (const zone of zones) {
    if (tx < zone.x || ty < zone.y || tx >= zone.x + zone.width || ty >= zone.y + zone.height) continue;
    if (!best || zone.width * zone.height < best.width * best.height) best = zone;
  }
  return best;
}

export function exitPoint(map: RoomMap, zone: Zone, px: number, py: number): { x: number; y: number } | null {
  const reach = Math.max(map.width, map.height);
  for (let ring = 1; ring <= reach; ring++) {
    let best: { x: number; y: number; distance: number } | null = null;
    const left = zone.x - ring;
    const top = zone.y - ring;
    const right = zone.x + zone.width - 1 + ring;
    const bottom = zone.y + zone.height - 1 + ring;
    for (let ty = top; ty <= bottom; ty++) {
      for (let tx = left; tx <= right; tx++) {
        if (ty !== top && ty !== bottom && tx !== left && tx !== right) continue;
        const cx = tx * tileSize + tileSize / 2;
        const cy = ty * tileSize + tileSize / 2;
        if (blockedAt(map.grid, cx, cy)) continue;
        const distance = Math.hypot(cx - px, cy - py);
        if (!best || distance < best.distance) best = { x: cx, y: cy, distance };
      }
    }
    if (best) return { x: best.x, y: best.y };
  }
  return null;
}

export function runsOf(map: RoomMap): { kind: TileKind; x: number; y: number; length: number }[] {
  const runs: { kind: TileKind; x: number; y: number; length: number }[] = [];
  for (let y = 0; y < map.height; y++) {
    let start = 0;
    for (let x = 1; x <= map.width; x++) {
      const kind = map.tiles[y * map.width + start];
      if (x < map.width && map.tiles[y * map.width + x] === kind) continue;
      runs.push({ kind, x: start, y, length: x - start });
      start = x;
    }
  }
  return runs;
}
