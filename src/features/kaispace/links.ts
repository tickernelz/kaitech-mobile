import Constants from 'expo-constants';
import type { Href } from 'expo-router';

export type GuestInvite = { baseUrl: string; token: string; zone: string | null };
export type RoomPush = { slug: string; zone: string | null };

export const defaultKaispaceHost = 'kaispace.io';

const routePrefix = 'kaispace/';
const roomPrefix = 'kaispace/room/';
const linkPattern = /^https:\/\/([^/?#]+)(\/[^?#]*)?(?:\?([^#]*))?(?:#.*)?$/i;
const workspacePath = /^\/@[A-Za-z0-9][A-Za-z0-9._-]{0,62}\/?$/;
const tokenPattern = /^[A-Za-z0-9_-]{16,128}$/;
export const slugPattern = /^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/;
export const zonePattern = /^[A-Za-z0-9_.:-]{1,128}$/;

let stashed: GuestInvite | null = null;
let links = 0;

export function kaispaceHost(): string {
  const host: unknown = Constants.expoConfig?.extra?.kaispaceHost;
  return typeof host === 'string' && host ? host : defaultKaispaceHost;
}

function linkParts(url: string, host: string): { path: string; query: string } | null {
  const parts = linkPattern.exec(url);
  if (!parts || parts[1].toLowerCase() !== host) return null;
  return { path: parts[2] ?? '', query: parts[3] ?? '' };
}

function queryValues(query: string): Map<string, string[]> | null {
  const values = new Map<string, string[]>();
  for (const pair of query.split('&')) {
    if (!pair) continue;
    const at = pair.indexOf('=');
    let key: string;
    let value: string;
    try {
      key = decodeURIComponent(at === -1 ? pair : pair.slice(0, at));
      value = at === -1 ? '' : decodeURIComponent(pair.slice(at + 1));
    } catch {
      return null;
    }
    values.set(key, [...(values.get(key) ?? []), value]);
  }
  return values;
}

export function isKaispaceLink(url: string, host = kaispaceHost()): boolean {
  return linkParts(url, host) !== null;
}

export function guestInviteFrom(url: string, host = kaispaceHost()): GuestInvite | null {
  const parts = linkParts(url, host);
  if (!parts || !workspacePath.test(parts.path)) return null;
  const values = queryValues(parts.query);
  const guest = values?.get('guest');
  const zone = values?.get('zone');
  if (guest?.length !== 1 || !tokenPattern.test(guest[0])) return null;
  if (zone && (zone.length !== 1 || !zonePattern.test(zone[0]))) return null;
  return { baseUrl: `https://${host}`, token: guest[0], zone: zone?.[0] ?? null };
}

export function stashGuestLink(url: string, host = kaispaceHost()): `/guest?link=${number}` {
  stashed = guestInviteFrom(url, host);
  links += 1;
  return `/guest?link=${links}`;
}

export function takeGuestInvite(): GuestInvite | null {
  const invite = stashed;
  stashed = null;
  return invite;
}

export function isKaispacePush(data: Record<string, unknown>): boolean {
  return typeof data.route === 'string' && data.route.startsWith(routePrefix);
}

export function roomFromPush(data: Record<string, unknown>): RoomPush | null {
  const route = data.route;
  if (typeof route !== 'string' || !route.startsWith(roomPrefix)) return null;
  const slug = route.slice(roomPrefix.length);
  if (!slugPattern.test(slug)) return null;
  const zone = typeof data.zone_id === 'string' && zonePattern.test(data.zone_id) ? data.zone_id : null;
  return { slug, zone };
}

export function kaispacePushHref(data: Record<string, unknown>): Href | null {
  const room = roomFromPush(data);
  if (room) return { pathname: '/kaispace/[slug]', params: room.zone ? { slug: room.slug, zone: room.zone } : { slug: room.slug } };
  return isKaispacePush(data) ? '/kaispace' : null;
}
