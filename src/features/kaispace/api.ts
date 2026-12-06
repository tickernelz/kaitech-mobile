import { ApiError } from '../../api/odoo';
import type { Account } from '../../auth/oauth';
import { kaispaceRequest, kaispaceSession } from './session';

export type Room = { id: string; name: string; slug: string; playerCount: number; maxPlayers: number; ownerName: string };
export type Lobby = { rooms: Room[]; canCreate: boolean };

export const lobbyPath = 'kaispace.lobby';
export const lobbyRefreshMs = 20_000;
export const roomNameMax = 50;

type Raw = Record<string, unknown>;

function count(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
}

export function roomFrom(value: unknown): Room | null {
  const raw = value && typeof value === 'object' && !Array.isArray(value) ? (value as Raw) : null;
  if (!raw || typeof raw.id !== 'string' || typeof raw.slug !== 'string' || !raw.slug || typeof raw.name !== 'string') return null;
  return {
    id: raw.id,
    name: raw.name,
    slug: raw.slug,
    playerCount: count(raw.playerCount),
    maxPlayers: count(raw.maxPlayers),
    ownerName: typeof raw.ownerDisplayName === 'string' ? raw.ownerDisplayName : '',
  };
}

export function busiest(rooms: Room[]): Room | null {
  return rooms.reduce<Room | null>((best, room) => (best && best.playerCount >= room.playerCount ? best : room), null);
}

export async function readLobby(account: Account, interactive = false): Promise<Lobby> {
  const body = await kaispaceRequest<{ rooms?: unknown }>(account, '/api/rooms', {}, interactive);
  const rooms = (Array.isArray(body?.rooms) ? body.rooms : []).map(roomFrom).filter((room): room is Room => room !== null);
  const session = await kaispaceSession(account);
  return { rooms, canCreate: session.user.accountRole === 'admin' };
}

export async function readRoom(account: Account, slug: string, interactive = false): Promise<Room> {
  const room = roomFrom(await kaispaceRequest<unknown>(account, `/api/rooms/${encodeURIComponent(slug)}`, {}, interactive));
  if (!room) throw new ApiError('server', 200);
  return room;
}

export async function createRoom(account: Account, name: string): Promise<Room> {
  const room = roomFrom(await kaispaceRequest<unknown>(account, '/api/rooms', { method: 'POST', body: { name: name.trim().slice(0, roomNameMax) } }, true));
  if (!room) throw new ApiError('server', 200);
  return room;
}

export function roomPath(slug: string): string {
  return `kaispace.room.${slug}`;
}
