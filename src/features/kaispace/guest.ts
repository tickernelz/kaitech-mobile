import { ApiError } from '../../api/odoo';
import { call } from '../../auth/oauth';
import { slugPattern, type GuestInvite } from './links';
import { embedSource } from './web/embed';

export type GuestSession = { baseUrl: string; token: string; roomSlug: string; roomName: string; name: string; zone: string | null };

export const guestNameMax = 40;
export const guestJoinPath = '/api/guest/join';
export const guestSignOutPath = '/api/auth/logout';

const guestKeys = ['vm_guest_token', 'vm_guest_room_slug', 'vm_guest_room_name', 'vm_guest_name'] as const;

export function guestRefused(status: number): ApiError {
  if (status === 400) return new ApiError('guest_input', status);
  if (status === 401) return new ApiError('guest_password', status);
  if (status === 404) return new ApiError('guest_link_invalid', status);
  if (status === 410) return new ApiError('guest_link_expired', status);
  if (status === 429) return new ApiError('rate_limited', status);
  return new ApiError(status >= 500 ? 'server' : 'unknown', status);
}

export async function joinAsGuest(invite: GuestInvite, name: string, password: string): Promise<GuestSession> {
  const answer = await call(`${invite.baseUrl}${guestJoinPath}`, {
    method: 'POST',
    credentials: 'include',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify({ token: invite.token, name: name.trim().slice(0, guestNameMax), password }),
  });
  if (answer.status !== 200) throw guestRefused(answer.status);
  const body = answer.body;
  const token = body?.token;
  const roomSlug = body?.roomSlug;
  const roomName = body?.roomName;
  const joinedAs = body?.name;
  if (typeof token !== 'string' || !token || typeof roomSlug !== 'string' || !slugPattern.test(roomSlug) || typeof roomName !== 'string' || typeof joinedAs !== 'string') {
    throw new ApiError('server', answer.status);
  }
  return { baseUrl: invite.baseUrl, token, roomSlug, roomName, name: joinedAs, zone: invite.zone };
}

export async function endGuestVisit(baseUrl: string): Promise<void> {
  await call(`${baseUrl}${guestSignOutPath}`, { method: 'POST', credentials: 'include', headers: { Accept: 'application/json' } }).catch(() => undefined);
}

export function guestRoomUrl(session: Pick<GuestSession, 'baseUrl' | 'zone'>): string {
  return `${session.baseUrl}/login?embed=mobile${session.zone ? `&zone=${encodeURIComponent(session.zone)}` : ''}`;
}

export function guestSignInScript(session: GuestSession): string {
  const values = { vm_guest_token: session.token, vm_guest_room_slug: session.roomSlug, vm_guest_room_name: session.roomName, vm_guest_name: session.name };
  return `try{localStorage.removeItem('vm_token');var v=${JSON.stringify(values)};for(var k in v){localStorage.setItem(k,v[k]);}}catch(e){}true;`;
}

export const guestSignOutScript = `try{${guestKeys.map((key) => `localStorage.removeItem('${key}');`).join('')}}catch(e){}try{window.ReactNativeWebView.postMessage(JSON.stringify({source:'${embedSource}',type:'left'}));}catch(e){}true;`;
